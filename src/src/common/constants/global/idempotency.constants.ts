// How long a stored answer can be replayed (seconds). Both stores use it.
export const IDEMPOTENCY_KEY_TTL_SECONDS = 24 * 60 * 60;

// Environment variable that picks where the keys live: `postgres` (default, durable) or `redis` (expires by itself,
// lost if Redis loses its data).
export const IDEMPOTENCY_DRIVER_ENV = 'IDEMPOTENCY_STORE_DRIVER';
export const IDEMPOTENCY_DRIVERS = ['postgres', 'redis'] as const;
export type IdempotencyDriver = (typeof IDEMPOTENCY_DRIVERS)[number];

// Redis key: `idempotency:<userId>:<key>`.
export const IDEMPOTENCY_REDIS_KEY_PREFIX = 'idempotency:';
