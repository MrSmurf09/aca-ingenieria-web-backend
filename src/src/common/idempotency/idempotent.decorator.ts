// libraries
import { applyDecorators, SetMetadata, UseInterceptors } from '@nestjs/common';

// idempotency
import { IdempotencyInterceptor } from './idempotency.interceptor';

// Metadata key under which the redacted field names travel from the decorator to the interceptor.
export const IDEMPOTENCY_REDACT_METADATA = 'idempotency:redact';

export interface IdempotentOptions {
  // Top-level fields of the answer that must not be kept: the first call returns them, a replay returns null.
  redact?: readonly string[];
}

// A retried request with the same `Idempotency-Key` returns the first answer instead of running twice. Use it on
// state-changing routes (create, password change) behind authentication. The answer is stored, so it must carry no
// secrets unless they are listed in `redact`.
export const Idempotent = (options: IdempotentOptions = {}) =>
  applyDecorators(
    SetMetadata(IDEMPOTENCY_REDACT_METADATA, options.redact ?? []),
    UseInterceptors(IdempotencyInterceptor)
  );
