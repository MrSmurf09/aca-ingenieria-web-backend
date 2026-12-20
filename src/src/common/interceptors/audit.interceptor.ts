// libraries
import { CallHandler, ExecutionContext, HttpException, Injectable, NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { Observable, catchError, tap, throwError } from 'rxjs';

// context
import { getRequestContext, setRequestUser } from '../context/request-context';

// decorators
import { AUDIT_METADATA_KEY, AuditOptions } from '../decorators/audit.decorator';

// services
import { LogService } from '../../repositories/log/log.service';

// dto
import { LOG_STATUS, LogStatus } from '../../repositories/log/dto/log.dto';

// utils
import { maskEmail, redactToJson, redactUrl } from '../utils/redact';

type AuditedRequest = Request & { user?: { id?: number } };

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly logService: LogService
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const options = this.reflector.get<AuditOptions | undefined>(AUDIT_METADATA_KEY, context.getHandler());
    if (!options) return next.handle();

    const request = context.switchToHttp().getRequest<AuditedRequest>();
    const response = context.switchToHttp().getResponse<{ statusCode: number }>();

    // Interceptors run after the guards, so req.user is already set for protected routes.
    if (request.user?.id !== undefined) setRequestUser(request.user.id);

    return next.handle().pipe(
      tap(() => this.record(options, request, LOG_STATUS.SUCCESS, response.statusCode)),
      catchError((error: unknown) => {
        const statusCode = error instanceof HttpException ? error.getStatus() : 500;
        this.record(options, request, LOG_STATUS.FAILURE, statusCode);
        return throwError(() => error);
      })
    );
  }

  // Fire-and-forget: the audit write never delays or breaks the response (LogService.createLog never throws).
  private record(options: AuditOptions, request: AuditedRequest, status: LogStatus, statusCode: number): void {
    const requestContext = getRequestContext();
    const body = request.body as { email?: unknown } | undefined;
    const [seconds, nanoseconds] = process.hrtime(requestContext?.startTime);
    const durationMs = requestContext ? Math.round(seconds * 1000 + nanoseconds / 1e6) : null;

    // An authenticated route has request.user; a route that resolves the account itself (the second login step reads it
    // from its challenge) sets it in the request context instead. Never taken from the body.
    const userId = request.user?.id ?? requestContext?.userId ?? null;

    void this.logService.createLog({
      action: options.action,
      method: request.method,
      url: redactUrl(request.originalUrl).slice(0, 500),
      params: redactToJson(request.params),
      query: redactToJson(request.query),
      body: redactToJson(request.body),
      description: options.description ?? null,
      status,
      statusCode,
      userId,
      actor: userId !== null ? null : maskEmail(body?.email),
      module: options.module,
      requestId: requestContext?.requestId ?? null,
      durationMs,
    });
  }
}
