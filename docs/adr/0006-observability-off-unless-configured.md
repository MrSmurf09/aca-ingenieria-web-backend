# ADR 0006: Observability is off unless configured

> 🇬🇧 **English** · [🇪🇸 Español](./0006-observability-off-unless-configured.es.md)

Status: accepted · Date: 2026-10-30

## Context

Every project cloned from this template needs traces and error grouping, but not every environment has a collector or a Sentry project. The instrumentations must patch `express` and `pg` before the application loads them, and Sentry and OpenTelemetry can both install their own instrumentation of `http`. Error reports are also the easiest way to leak a body, a header or a token to a third party.

## Decision

Both tools are off unless their variable is set: `OTEL_EXPORTER_OTLP_ENDPOINT` starts tracing, `SENTRY_DSN` starts Sentry; without them nothing is created, nothing is sent and nothing fails. `src/instrumentation.ts` is the first import of `main.ts`, so the start command stays `node dist/main`. OpenTelemetry owns tracing (only the `http`, `express` and `pg` instrumentations); Sentry is errors-only, with no default integration and no tracer provider of its own. `GlobalExceptionFilter` hands Sentry the failures with status 500 and up, and `beforeSend` removes everything but method, path, user id and the `requestId` tag.

## Consequences

A base project runs and is tested with neither service. Turning them on is a deployment decision (variables), not a code change. Sentry never sees 4xx. The one exception to "5xx goes to Sentry" is the 503 that `/ready` answers while the app drains for a graceful shutdown: it is expected, so it is not reported (a 503 because the database or Redis is down still is). Traces carry the HTTP server span and the `pg` queries; the per-middleware spans of `instrumentation-express` do not appear with Express 5 (checked on the compiled app), which is accepted. Only traces are exported: metrics and logs stay off even though the standard endpoint variable is set. The cost is that the code path with the services on is only exercised by tests that inject an in-memory exporter and a Sentry test transport, not by a real collector.

## Alternatives considered

The `auto-instrumentations-node` bundle: far larger than the three instrumentations needed. `--require` in the Docker command: changes the start command and the image for no gain over a first import. Sentry's own tracing or its `SentryGlobalFilter`: a second instrumentation next to OpenTelemetry, and a filter that competes with ours.

## Where to look

- `src/instrumentation.ts`, `common/observability/tracing.ts`, `common/observability/sentry.ts`
- `common/filters/global-exception.filter.ts`, `infrastructure/winston/logger.winston.ts`
- `docs/architecture.md`, "Observability"
