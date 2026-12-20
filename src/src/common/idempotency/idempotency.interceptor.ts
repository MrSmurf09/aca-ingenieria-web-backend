// libraries
import { createHash } from 'crypto';
import { isUUID } from 'class-validator';
import { Request, Response } from 'express';
import { CallHandler, ExecutionContext, HttpStatus, Inject, Injectable, NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { HTTP_CODE_METADATA } from '@nestjs/common/constants';
import { catchError, from, mergeMap, Observable, of, switchMap, throwError } from 'rxjs';

// constants
import * as CONSTANTS_GLOBAL_ERROR from '../constants/global/error.json';

// exceptions
import { AppException } from '../exceptions/app.exception';

// idempotency
import { IDEMPOTENCY_STORE, IdempotencyStore } from './idempotency.store';
import { IDEMPOTENCY_REDACT_METADATA } from './idempotent.decorator';
import { redactBody } from './redact-body';

const IDEMPOTENCY_HEADER = 'idempotency-key';

/**
 * Behind @Idempotent(). With an `Idempotency-Key` header (a UUID) a retried request does not run twice: the same key
 * and body get the stored answer, a different body is refused (422) and a call still running is refused (409). A
 * request without the header, or without an authenticated user to scope the key to, runs as usual. The body is
 * hashed; credential headers never are, and the answer of an @Idempotent() route must carry no secrets.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(
    @Inject(IDEMPOTENCY_STORE) private readonly store: IdempotencyStore,
    private readonly reflector: Reflector
  ) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    if (context.getType() !== 'http') return next.handle();

    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: { id?: number }; file?: { buffer?: Buffer } }>();
    const response = context.switchToHttp().getResponse<Response>();
    const key = request.headers[IDEMPOTENCY_HEADER];
    const userId = request.user?.id;
    if (key === undefined || userId === undefined) return next.handle();
    if (typeof key !== 'string' || !isUUID(key)) {
      throw new AppException(CONSTANTS_GLOBAL_ERROR.idempotencyInvalidKey, HttpStatus.BAD_REQUEST);
    }

    const begin = await this.store.begin({
      userId,
      key,
      method: request.method,
      path: request.originalUrl.split('?')[0],
      requestHash: this.hashRequest(request),
    });

    if (begin.kind === 'mismatch') {
      throw new AppException(CONSTANTS_GLOBAL_ERROR.idempotencyMismatch, HttpStatus.UNPROCESSABLE_ENTITY);
    }
    if (begin.kind === 'in_progress') {
      throw new AppException(CONSTANTS_GLOBAL_ERROR.idempotencyInProgress, HttpStatus.CONFLICT);
    }
    if (begin.kind === 'replay') {
      response.status(begin.status);
      return of(begin.body);
    }

    // Nest applies the route's status after the interceptors, so it is read from the route, not from the response.
    const status =
      (Reflect.getMetadata(HTTP_CODE_METADATA, context.getHandler()) as number | undefined) ??
      (request.method === 'POST' ? HttpStatus.CREATED : HttpStatus.OK);

    const redact = this.reflector.get<readonly string[] | undefined>(IDEMPOTENCY_REDACT_METADATA, context.getHandler());

    return next.handle().pipe(
      // Awaited before the answer leaves, so a client that retries at once already finds it stored. What is stored
      // has the `redact` fields nulled: the client gets them once, a replay does not.
      switchMap(async (body: unknown) => {
        await this.store.complete(userId, key, status, redactBody(body, redact ?? []));
        return body;
      }),
      catchError((error: unknown) =>
        from(this.store.release(userId, key)).pipe(mergeMap(() => throwError(() => error)))
      )
    );
  }

  // The JSON body, plus the SHA-256 of the uploaded file when the request is a multipart upload (multer has parsed
  // it by now): the same key with a different file must not replay the first answer.
  private hashRequest(request: Request & { file?: { buffer?: Buffer } }): string {
    const hash = createHash('sha256').update(JSON.stringify((request.body as unknown) ?? {}));
    if (request.file?.buffer) hash.update(createHash('sha256').update(request.file.buffer).digest('hex'));
    return hash.digest('hex');
  }
}
