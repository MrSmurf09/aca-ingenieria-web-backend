// libraries
import { randomUUID } from 'node:crypto';
import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';

// context
import { RequestContext, runWithRequestContext } from '../context/request-context';

// utils
import { redact, redactUrl } from '../utils/redact';
import { resolveLocale } from '../utils/resolve-locale';

// logs
import { logger } from '../../infrastructure/winston/logger.winston';

export const REQUEST_ID_HEADER = 'x-request-id';
const MAX_REQUEST_ID_LENGTH = 100;

// Accepts an incoming id only if it is a short printable token (it ends up in logs and headers).
const resolveRequestId = (incoming: string | string[] | undefined): string => {
  const candidate = Array.isArray(incoming) ? incoming[0] : incoming;
  return candidate && candidate.length <= MAX_REQUEST_ID_LENGTH && /^[\w.:-]+$/.test(candidate)
    ? candidate
    : randomUUID();
};

@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    const requestId = resolveRequestId(req.headers[REQUEST_ID_HEADER]);
    const startTime = process.hrtime();
    const safeUrl = redactUrl(req.originalUrl);

    res.setHeader(REQUEST_ID_HEADER, requestId);

    // Kept by reference: setRequestUser() fills userId later and the 'finish' listener reads it back.
    const locale = resolveLocale(req.headers['accept-language']);
    const context: RequestContext = { requestId, method: req.method, url: safeUrl, startTime, locale };

    runWithRequestContext(context, () => {
      res.on('finish', () => {
        const [seconds, nanoseconds] = process.hrtime(startTime);
        const durationMs = Number((seconds * 1000 + nanoseconds / 1e6).toFixed(2));
        const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';

        // Headers and body are never logged here: use @Audit for payloads (they are redacted there).
        logger.log({
          level,
          message: `${req.method} ${safeUrl} ${res.statusCode} ${durationMs}ms`,
          context: 'HttpAccess',
          requestId,
          userId: context.userId,
          meta: redact({ method: req.method, url: safeUrl, statusCode: res.statusCode, durationMs }),
        });
      });

      next();
    });
  }
}
