// libraries
import { Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import Redis from 'ioredis';

// constants
import { REDIS_CLIENT } from '../constants/global/redis.constants';
import { IDEMPOTENCY_KEY_TTL_SECONDS, IDEMPOTENCY_REDIS_KEY_PREFIX } from '../constants/global/idempotency.constants';

// idempotency
import { IdempotencyBegin, IdempotencyEntry, IdempotencyStore } from './idempotency.store';

interface StoredKey {
  state: 'in_progress' | 'done';
  method: string;
  path: string;
  requestHash: string;
  responseStatus?: number;
  responseBody?: unknown;
}

/**
 * Redis store of the idempotency keys: `SET NX EX` decides concurrent requests (only one wins), and Redis expires the
 * keys itself. If Redis fails the request is refused with 503: running it without the guard could repeat a payment or
 * an email, which is what the key exists to prevent.
 */
@Injectable()
export class RedisIdempotencyStore implements IdempotencyStore {
  private readonly logger = new Logger(RedisIdempotencyStore.name);

  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async begin(entry: IdempotencyEntry): Promise<IdempotencyBegin> {
    const redisKey = this.keyOf(entry.userId, entry.key);
    const fresh: StoredKey = {
      state: 'in_progress',
      method: entry.method,
      path: entry.path,
      requestHash: entry.requestHash,
    };
    return await this.guarded(async () => {
      // Twice: the second pass runs when the key expired between the failed SET and the GET.
      for (let attempt = 0; attempt < 2; attempt++) {
        if ((await this.redis.set(redisKey, JSON.stringify(fresh), 'EX', IDEMPOTENCY_KEY_TTL_SECONDS, 'NX')) === 'OK') {
          return { kind: 'new' } as const;
        }
        const raw = await this.redis.get(redisKey);
        if (!raw) continue;

        const stored = JSON.parse(raw) as StoredKey;
        if (stored.method !== entry.method || stored.path !== entry.path || stored.requestHash !== entry.requestHash) {
          return { kind: 'mismatch' } as const;
        }
        if (stored.state === 'in_progress') return { kind: 'in_progress' } as const;
        return { kind: 'replay', status: stored.responseStatus ?? 200, body: stored.responseBody } as const;
      }
      return { kind: 'in_progress' } as const;
    });
  }

  async complete(userId: number, key: string, status: number, body: unknown): Promise<void> {
    const redisKey = this.keyOf(userId, key);
    await this.guarded(async () => {
      const [raw, remainingSeconds] = await Promise.all([this.redis.get(redisKey), this.redis.ttl(redisKey)]);
      // Expired meanwhile (a call that outlived the key's life): nothing to complete.
      if (!raw || remainingSeconds <= 0) return;
      const stored = {
        ...(JSON.parse(raw) as StoredKey),
        state: 'done',
        responseStatus: status,
        responseBody: body ?? null,
      };
      // Same expiry as the reservation: the answer is kept for the time counted from the first request, not from its end.
      await this.redis.set(redisKey, JSON.stringify(stored), 'EX', remainingSeconds);
    });
  }

  async release(userId: number, key: string): Promise<void> {
    await this.guarded(() => this.redis.del(this.keyOf(userId, key)));
  }

  // Redis expires the keys by itself.
  purgeExpired(): Promise<number> {
    return Promise.resolve(0);
  }

  private keyOf(userId: number, key: string): string {
    return `${IDEMPOTENCY_REDIS_KEY_PREFIX}${userId}:${key}`;
  }

  private async guarded<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      this.logger.error('Idempotency store unavailable', error);
      throw new ServiceUnavailableException();
    }
  }
}
