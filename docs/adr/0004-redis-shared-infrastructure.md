# ADR 0004: Redis is shared infrastructure

> 🇬🇧 **English** · [🇪🇸 Español](./0004-redis-shared-infrastructure.es.md)

Status: accepted · Date: 2026-10-29

## Context

Email delivery, the permissions cache and optionally idempotency need state shared between requests and, later, between app instances. Doing the work inside the request made a slow SMTP server a slow API.

## Decision

Redis is a required service (`REDIS_URL`). It backs the email queue (BullMQ, worker in the same process), the permissions cache (`permissions:user:<id>`, 300 s TTL) and the optional idempotency store. Cache entries are invalidated after the database commit; an unreachable Redis is a cache miss, never a failed request (except the Redis idempotency store, which answers 503). `/ready` reports Redis.

## Consequences

The app does not start without Redis. Nothing durable lives there except queued email jobs, and local Redis persists nothing. A change to roles, permissions, workspaces or actions must call the cache invalidation in `PermissionsCacheService`. Tests use Redis index 15 only.

## Alternatives considered

In-process queue and cache: rejected because it breaks with more than one instance. A separate worker process: deferred, the queue and processor are already isolated in `common/queue/`.

## Where to look

- `common/redis/`, `common/queue/`, `common/service/permissions-cache.service.ts`
- `docs/architecture.md`, "Redis, queues and cache"
