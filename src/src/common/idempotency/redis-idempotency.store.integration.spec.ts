// libraries
import { ServiceUnavailableException } from '@nestjs/common';
import Redis from 'ioredis';

// testing
import { getTestRedisUrl } from '../../testing/test-redis';

// constants
import { IDEMPOTENCY_KEY_TTL_SECONDS } from '../constants/global/idempotency.constants';

// idempotency
import { IdempotencyEntry } from './idempotency.store';
import { RedisIdempotencyStore } from './redis-idempotency.store';

describe('RedisIdempotencyStore (integration)', () => {
  let redis: Redis;
  let store: RedisIdempotencyStore;

  const entry: IdempotencyEntry = {
    userId: 7,
    key: '2f6c1d1e-7f3a-4d3b-9a55-0c1f4f9a8b11',
    method: 'POST',
    path: '/api/v1/user/create-user',
    requestHash: 'a'.repeat(64),
  };
  const redisKey = `idempotency:${entry.userId}:${entry.key}`;

  beforeAll(() => {
    redis = new Redis(getTestRedisUrl());
  });

  afterAll(async () => {
    await redis.quit();
  });

  beforeEach(async () => {
    store = new RedisIdempotencyStore(redis);
    await redis.del(redisKey);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reserves a new key with the retention TTL', async () => {
    expect(await store.begin(entry)).toEqual({ kind: 'new' });

    const ttl = await redis.ttl(redisKey);
    expect(ttl).toBeGreaterThan(IDEMPOTENCY_KEY_TTL_SECONDS - 5);
    expect(ttl).toBeLessThanOrEqual(IDEMPOTENCY_KEY_TTL_SECONDS);
  });

  it('refuses a second call while the first one runs', async () => {
    await store.begin(entry);

    expect(await store.begin(entry)).toEqual({ kind: 'in_progress' });
  });

  it('replays the stored answer once the call is complete and keeps the original expiry', async () => {
    await store.begin(entry);
    const ttlBefore = await redis.ttl(redisKey);

    await store.complete(entry.userId, entry.key, 201, { ok: true });

    expect(await store.begin(entry)).toEqual({ kind: 'replay', status: 201, body: { ok: true } });
    expect(await redis.ttl(redisKey)).toBeLessThanOrEqual(ttlBefore);
  });

  it('refuses the same key with another body, method or path', async () => {
    await store.begin(entry);

    expect(await store.begin({ ...entry, requestHash: 'b'.repeat(64) })).toEqual({ kind: 'mismatch' });
    expect(await store.begin({ ...entry, path: '/api/v1/other' })).toEqual({ kind: 'mismatch' });
    expect(await store.begin({ ...entry, method: 'PUT' })).toEqual({ kind: 'mismatch' });
  });

  it('frees the key on release so the client can retry with it', async () => {
    await store.begin(entry);
    await store.release(entry.userId, entry.key);

    expect(await store.begin(entry)).toEqual({ kind: 'new' });
  });

  it('keeps one account from seeing the keys of another', async () => {
    await store.begin(entry);

    expect(await store.begin({ ...entry, userId: 8 })).toEqual({ kind: 'new' });
    await redis.del(`idempotency:8:${entry.key}`);
  });

  it('has nothing to purge: Redis expires the keys itself', async () => {
    expect(await store.purgeExpired()).toBe(0);
  });

  it('refuses the request with 503 when Redis fails, instead of running it unprotected', async () => {
    vi.spyOn(redis, 'set').mockRejectedValue(new Error('connect ECONNREFUSED 10.0.0.6:6379'));

    const error = await store.begin(entry).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ServiceUnavailableException);
    expect(JSON.stringify((error as ServiceUnavailableException).getResponse())).not.toContain('ECONNREFUSED');
  });
});
