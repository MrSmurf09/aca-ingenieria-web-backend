// constants
import {
  DEFAULT_FILE_MAX_BYTES,
  FILE_ALLOWED_MIME_ENV,
  FILE_MAX_BYTES_ENV,
  MAX_CONFIGURABLE_FILE_BYTES,
  MIME_EXTENSIONS,
} from '../constants/global/storage.constants';

// Read from `process.env` (like EnvironmentService) because a route's multer limit is needed when its decorator runs,
// at import time, before any provider exists. A wrong value fails at startup, never later.
export function resolveFileMaxBytes(source: NodeJS.ProcessEnv = process.env): number {
  const raw = source[FILE_MAX_BYTES_ENV] ?? '';
  if (raw === '') return DEFAULT_FILE_MAX_BYTES;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > MAX_CONFIGURABLE_FILE_BYTES) {
    throw new Error(
      `Environment variable ${FILE_MAX_BYTES_ENV} must be an integer between 1 and ${MAX_CONFIGURABLE_FILE_BYTES}.`
    );
  }
  return value;
}

export function resolveAllowedMime(source: NodeJS.ProcessEnv = process.env): string[] {
  const supported = Object.keys(MIME_EXTENSIONS);
  const raw = (source[FILE_ALLOWED_MIME_ENV] ?? '').trim();
  if (raw === '') return supported;
  const requested = raw.split(',').map((item) => item.trim());
  const unknown = requested.filter((item) => !supported.includes(item));
  if (unknown.length > 0) {
    throw new Error(`Environment variable ${FILE_ALLOWED_MIME_ENV} has unsupported types: ${unknown.join(', ')}.`);
  }
  return requested;
}
