// libraries
import * as Sentry from '@sentry/nestjs';

// utils
import { maskEmail, redact } from '../utils/redact';

// A database error can echo the row it rejected (`Key (email)=(ada@example.com) already exists`).
const EMAIL_PATTERN = /[^\s@()'"<>]+@[^\s@()'"<>]+/g;

export interface SentryOptions {
  // SENTRY_DSN. Empty: Sentry stays off and nothing is created.
  dsn?: string;
  environment?: string;
  // Replaces the HTTP transport; the tests read the events from it.
  transport?: Sentry.NodeOptions['transport'];
}

export interface SentryRequestInfo {
  requestId?: string | null;
  userId?: number | null;
}

// Last line of defence for what leaves the process: only the method, the path (no query string, no fragment), the user
// id and the tags are kept. Bodies, headers, cookies, the client's IP and any value under a sensitive key never go.
export function scrubSentryEvent<T extends Sentry.ErrorEvent>(event: T): T {
  if (event.request) {
    const { method, url } = event.request;
    event.request = { method, url: url?.split(/[?#]/)[0] };
  }
  const userId = event.user?.id;
  event.user = userId === undefined ? undefined : { id: userId };
  if (event.extra) event.extra = redact(event.extra) as typeof event.extra;
  if (event.contexts) event.contexts = redact(event.contexts) as typeof event.contexts;
  event.exception?.values?.forEach((item) => {
    if (item.value) item.value = item.value.replace(EMAIL_PATTERN, (email) => maskEmail(email) ?? email);
  });
  event.breadcrumbs = undefined;
  return event;
}

// Errors only: Sentry reports exceptions that the GlobalExceptionFilter hands over, nothing else. Tracing is the job
// of OpenTelemetry (tracing.ts), so no default integration is installed (they would instrument http/express a
// second time) and the SDK does not register its own tracer provider.
export function initSentry(options: SentryOptions): boolean {
  const dsn = options.dsn?.trim();
  if (!dsn) return false;

  Sentry.init({
    dsn,
    environment: options.environment,
    defaultIntegrations: false,
    integrations: [Sentry.dedupeIntegration(), Sentry.linkedErrorsIntegration()],
    enableOpenTelemetrySetup: false,
    enableRuntimeChannelInjection: false,
    beforeSend: scrubSentryEvent,
    ...(options.transport ? { transport: options.transport } : {}),
  });
  return true;
}

// Only the GlobalExceptionFilter calls this, and only for status >= 500. A no-op while Sentry is off.
export function captureServerError(exception: unknown, info: SentryRequestInfo): void {
  if (!Sentry.isInitialized()) return;
  Sentry.captureException(exception, {
    tags: info.requestId ? { requestId: info.requestId } : undefined,
    user: info.userId === null || info.userId === undefined ? undefined : { id: String(info.userId) },
  });
}

export async function closeSentry(): Promise<void> {
  if (Sentry.isInitialized()) await Sentry.close(2000);
}
