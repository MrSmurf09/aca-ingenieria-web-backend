// libraries
import Redis from 'ioredis';

// Redis database index the integration tests use. Anything else may hold development data, so it is refused.
export const TEST_REDIS_DATABASE = 15;

// Default matches compose.local.yaml (the Redis service of `mise run dev`). Override with TEST_REDIS_URL (e.g. in CI).
export function getTestRedisUrl(): string {
  const url = process.env.TEST_REDIS_URL ?? `redis://localhost:6317/${TEST_REDIS_DATABASE}`;
  const index = new URL(url).pathname.replace('/', '');

  // The suite flushes the database: it must never point at one that is not meant for tests.
  if (index !== String(TEST_REDIS_DATABASE)) {
    throw new Error(`The test Redis URL must use database index ${TEST_REDIS_DATABASE} (received: /${index}).`);
  }
  return url;
}

// Empties the test database only (FLUSHDB: the rest of the server is never touched).
export async function flushTestRedis(): Promise<void> {
  const client = new Redis(getTestRedisUrl());
  try {
    await client.flushdb();
  } finally {
    await client.quit();
  }
}

// Drops the cached permissions only. Tests that change roles or overrides straight in SQL (as an admin's write
// would, but without going through the services that invalidate) call it so the next request sees the change.
export async function clearTestPermissionsCache(): Promise<void> {
  const client = new Redis(getTestRedisUrl());
  try {
    const keys = await client.keys('permissions:*');
    if (keys.length > 0) await client.del(...keys);
  } finally {
    await client.quit();
  }
}

// The per-account counters of wrong recovery codes are keyed by user id, and the tests restart the ids from 1.
export async function clearTestRecoveryFailures(): Promise<void> {
  await clearTestKeys('recovery:failures:*');
}

// Activation links point to user ids too, and the ids restart from 1 in every test.
export async function clearTestActivationTokens(): Promise<void> {
  await clearTestKeys('activation:*');
}

async function clearTestKeys(pattern: string): Promise<void> {
  const client = new Redis(getTestRedisUrl());
  try {
    const keys = await client.keys(pattern);
    if (keys.length > 0) await client.del(...keys);
  } finally {
    await client.quit();
  }
}
