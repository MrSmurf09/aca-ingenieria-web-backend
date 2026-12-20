// libraries
import { HttpException, HttpStatus } from '@nestjs/common';

// constants
import { DEFAULT_LOCALE, Locale } from '../constants/global/locale.constants';

// An entry of an `errors.json` catalog: a stable code plus one text per supported language.
export interface ErrorEntry {
  code: string;
  messages: Record<Locale, string>;
}

export interface AppExceptionOptions {
  // Values for the `{name}` placeholders of the message.
  params?: Record<string, string | number>;
  // Seconds the client must wait; the filter sends it as the Retry-After header.
  retryAfterSeconds?: number;
  cause?: unknown;
  // A planned or routine condition (e.g. maintenance), not a failure: logged as a warning and not stored in log_error.
  expected?: boolean;
  // Per-field problems of a validation error; the filter sends them as `details`.
  details?: { field: string; constraint: string; message: string }[];
}

// The response body carries the default-language text so anything reading getResponse() (audit, logs)
// stays readable; the filter picks the text of the request language.
export class AppException extends HttpException {
  readonly code: string;

  constructor(
    readonly entry: ErrorEntry,
    status: HttpStatus,
    readonly settings: AppExceptionOptions = {}
  ) {
    super(
      { code: entry.code, message: entry.messages[DEFAULT_LOCALE], retryAfterSeconds: settings.retryAfterSeconds },
      status,
      { cause: settings.cause }
    );
    this.code = entry.code;
  }
}
