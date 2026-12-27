// utils
import { redact, redactUrl } from '../../../common/utils/redact';

// Bogota has no daylight saving time, so a calendar day always starts at the same offset from UTC.
const BOGOTA_OFFSET = '-05:00';
const DAY_MS = 24 * 60 * 60 * 1000;

// First instant of a calendar day in Bogota (the filters ask for whole days).
export const startOfDay = (day: string): Date => new Date(`${day}T00:00:00${BOGOTA_OFFSET}`);

// First instant of the day after: the upper bound is exclusive, so the last day asked for is included whole.
export const startOfNextDay = (day: string): Date => new Date(startOfDay(day).getTime() + DAY_MS);

// Rows store request data as JSON text that was already redacted when it was written. It is parsed and redacted again
// on the way out, so a row written by an older version, or by a path that forgot to redact, never leaks a secret.
// Text that is not JSON is never returned as it is.
export const safeJson = (text: string | null): unknown => {
  if (text === null || text === undefined || text === '') return null;
  try {
    return redact(JSON.parse(text));
  } catch {
    return '[UNREADABLE]';
  }
};

export const safeUrl = (url: string | null): string | null => (url === null ? null : redactUrl(url));
