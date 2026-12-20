# ADR 0005: Idempotency keys stay in PostgreSQL by default

> 🇬🇧 **English** · [🇪🇸 Español](./0005-idempotency-in-postgres-by-default.es.md)

Status: accepted · Date: 2026-10-29

## Context

A `POST` with a one-time effect must not run twice when the client retries. The key store needs to survive a restart and agree with the transaction that did the work.

## Decision

The `IDEMPOTENCY_STORE` interface has two implementations. `postgres` (default) is durable and shares the database's availability. `redis` (`IDEMPOTENCY_STORE_DRIVER=redis`) is opt-in: `SET NX EX`, and it answers 503 when Redis fails rather than running the request unprotected.

## Consequences

A base project works with the database alone for this concern. Teams that need lower latency switch the driver with one variable. The nightly purge cleans the PostgreSQL store; the Redis store expires its keys by TTL.

## Alternatives considered

Redis only: rejected because a Redis loss would lose the guarantee for payments and emails. Skipping the check on Redis failure: rejected because it silently allows duplicates.

## Where to look

- `common/idempotency/`, `repositories/idempotency-key/idempotency-key.module.ts`
- `docs/architecture.md`, "Idempotency"
