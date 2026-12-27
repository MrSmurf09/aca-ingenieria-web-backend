// libraries
import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { Request, Response } from 'express';

// context
import { getRequestContext } from '../context/request-context';

// constants
import * as CONSTANTS_GLOBAL_ERROR from '../constants/global/error.json';
import { DEFAULT_LOCALE } from '../constants/global/locale.constants';
import { SHUTTING_DOWN_STATUS } from '../constants/global/shutdown.constants';

// exceptions
import { AppException } from '../exceptions/app.exception';

// services
import { LogsErrorService } from '../../repositories/logs-error/logs-error.service';
import { ErrorMessageService } from '../service/error-message.service';

// utils
import { redactToJson, redactUrl, redactText } from '../utils/redact';

// observability
import { captureServerError } from '../observability/sentry';

// Stands in for the text a body-parser failure repeats from the request.
const BODY_PARSER_FAILURE_TEXT = 'The request body could not be read.';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  constructor(
    private readonly logsErrorService: LogsErrorService,
    private readonly errorMessageService: ErrorMessageService
  ) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request & { user?: { id?: number } }>();
    const response = http.getResponse<Response>();

    const isHttp = exception instanceof HttpException;
    const bodyParserStatus = this.resolveBodyParserStatus(exception);
    const statusCode = isHttp ? exception.getStatus() : (bodyParserStatus ?? HttpStatus.INTERNAL_SERVER_ERROR);
    const requestContext = getRequestContext();
    const appError = this.resolveAppError(exception);
    const locale = requestContext?.locale ?? DEFAULT_LOCALE;
    // The details of an unexpected error stay in log_error; the client only gets the generic text in its language.
    const unexpected = !isHttp && bodyParserStatus === undefined;
    const rawMessage = this.resolveMessage(exception);
    const message = appError
      ? this.errorMessageService.resolve(appError.entry, locale, appError.settings.params)
      : unexpected
        ? this.errorMessageService.resolve(CONSTANTS_GLOBAL_ERROR.internalServerError, locale)
        : rawMessage;
    const requestId = requestContext?.requestId ?? null;
    const stack = exception instanceof Error ? exception.stack : undefined;
    // Logs are always in the default language so the team reads them the same whatever the client asked for.
    // The reader of the body repeats the text around a failure: it is never stored or logged, a fixed text stands in.
    const bodyParserFailure = bodyParserStatus !== undefined || this.isBodyParseFailure(exception);
    const text = bodyParserFailure
      ? BODY_PARSER_FAILURE_TEXT
      : appError
        ? this.errorMessageService.resolve(appError.entry, DEFAULT_LOCALE, appError.settings.params)
        : Array.isArray(rawMessage)
          ? rawMessage.join('; ')
          : rawMessage;
    const errorCode = appError?.code ?? (unexpected ? CONSTANTS_GLOBAL_ERROR.internalServerError.code : null);
    const expected = appError?.settings.expected === true;
    const level = statusCode >= 500 && !expected ? 'error' : 'warn';

    const summary = `${request.method} ${redactUrl(request.originalUrl)} -> ${statusCode} ${text}`;
    if (level === 'error') this.logger.error(summary, stack);
    else this.logger.warn(summary);

    if (!expected)
      void this.logsErrorService.saveError({
        level,
        // Free text can quote the request (a JSON that fails to parse is echoed): mask what looks like a secret.
        message: redactText(text),
        stack: bodyParserFailure || !stack ? null : redactText(stack),
        context:
          `${request.method} ${(request.route as { path?: string } | undefined)?.path ?? redactUrl(request.originalUrl)}`.slice(
            0,
            255
          ),
        requestId,
        userId: request.user?.id ?? requestContext?.userId ?? null,
        url: redactUrl(request.originalUrl).slice(0, 500),
        method: request.method,
        statusCode,
        errorCode,
        request: redactToJson({ body: request.body as unknown, params: request.params, query: request.query }),
        // The answer of a body-parser failure repeats the text around it, like the message.
        additionalInfo: bodyParserFailure ? null : redactToJson(isHttp ? exception.getResponse() : undefined),
      });

    // Only server failures go to Sentry (a no-op while it is off); the 4xx of the catalog are the client's doing.
    // The 503 of /ready while the app drains is how a graceful shutdown tells the proxy to stop routing: not a failure.
    const draining = isHttp && this.isShuttingDownAnswer(exception.getResponse());
    if (statusCode >= 500 && !expected && !draining)
      captureServerError(exception, { requestId, userId: request.user?.id ?? requestContext?.userId ?? null });

    if (response.headersSent) return;
    const retryAfter = isHttp
      ? (this.resolveRetryAfter(exception) ?? this.resolveThrottlerRetryAfter(exception, response))
      : undefined;
    if (retryAfter) response.setHeader('Retry-After', String(retryAfter));
    response.status(statusCode).json({
      statusCode,
      message,
      errorCode: errorCode ?? undefined,
      details: appError?.settings.details,
      requestId: requestId ?? undefined,
      timestamp: new Date().toISOString(),
    });
  }

  // The throttler guard throws its own exception; it is reported with the same code as a lockout.
  private resolveAppError(exception: unknown): AppException | undefined {
    if (exception instanceof AppException) return exception;
    if (exception instanceof ThrottlerException) {
      return new AppException(CONSTANTS_GLOBAL_ERROR.tooManyAttempts, HttpStatus.TOO_MANY_REQUESTS);
    }
    return undefined;
  }

  // Lockouts say how long to wait (the throttler sets its own header).
  private resolveRetryAfter(exception: HttpException): number | undefined {
    const body = exception.getResponse();
    if (typeof body !== 'object') return undefined;
    const { retryAfterSeconds } = body as { retryAfterSeconds?: unknown };
    return typeof retryAfterSeconds === 'number' ? retryAfterSeconds : undefined;
  }

  // With named throttlers the guard sets `Retry-After` (default) or `Retry-After-<name>` (e.g. `-account`), never a
  // single standard header; the longest wait is re-sent as `Retry-After` so clients need not know the names.
  private resolveThrottlerRetryAfter(exception: unknown, response: Response): number | undefined {
    if (!(exception instanceof ThrottlerException)) return undefined;
    const waits = Object.entries(response.getHeaders())
      .filter(([name]) => name === 'retry-after' || name.startsWith('retry-after-'))
      .map(([, value]) => Number(Array.isArray(value) ? value[0] : value))
      .filter((seconds) => Number.isFinite(seconds) && seconds > 0);
    return waits.length > 0 ? Math.ceil(Math.max(...waits)) : undefined;
  }

  // Express body parsing (body too large, malformed JSON) fails with a plain error that carries a 4xx `status`
  // and `expose: true`; it is the client's mistake, not a server failure.
  private resolveBodyParserStatus(exception: unknown): number | undefined {
    if (exception instanceof HttpException || typeof exception !== 'object' || exception === null) return undefined;
    const { status, expose } = exception as { status?: unknown; expose?: unknown };
    return expose === true && typeof status === 'number' && status >= 400 && status < 500 ? status : undefined;
  }

  // The body reader reports malformed JSON as a 400 whose cause is its own `entity.parse.failed` error, and that error repeats
  // the text around the failure.
  private isBodyParseFailure(exception: unknown): boolean {
    if (!(exception instanceof HttpException)) return false;
    return (exception.cause as { type?: unknown } | undefined)?.type === 'entity.parse.failed';
  }

  // 5xx details are never sent to the client (they are in log_error under the same requestId).
  private isShuttingDownAnswer(body: unknown): boolean {
    return typeof body === 'object' && body !== null && (body as { status?: unknown }).status === SHUTTING_DOWN_STATUS;
  }

  private resolveMessage(exception: unknown): string | string[] {
    if (!(exception instanceof HttpException)) {
      return this.resolveBodyParserStatus(exception) ? (exception as Error).message : 'Internal server error';
    }
    const body = exception.getResponse();
    if (typeof body === 'string') return body;
    const { message } = body as { message?: string | string[] };
    return message ?? exception.message;
  }
}
