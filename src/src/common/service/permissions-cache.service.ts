// libraries
import { Inject, Injectable, Logger } from '@nestjs/common';
import Redis from 'ioredis';

// constants
import { REDIS_CLIENT } from '../constants/global/redis.constants';
import {
  PERMISSIONS_CACHE_KEY_PREFIX,
  PERMISSIONS_CACHE_LOG_INTERVAL_MS,
  PERMISSIONS_CACHE_SCAN_COUNT,
  PERMISSIONS_CACHE_TTL_DEFAULT_SECONDS,
  PERMISSIONS_CACHE_TTL_MAX_SECONDS,
} from '../constants/global/permissions-cache.constants';

// services
import { EnvironmentService } from './environment.service';

// What is cached per user: the effective permission keys, and the role they came from so a role change can find them.
export interface CachedPermissions {
  roleId: number | null;
  keys: string[];
}

/**
 * Per-user cache of the effective permission keys (see PermissionsResolverService). It never throws: any Redis error
 * is a cache miss on read and a no-op on write, so the guard falls back to PostgreSQL. It stores keys, not decisions:
 * a blocked or deleted account is still rejected by the JWT strategy before any cached key is read.
 */
@Injectable()
export class PermissionsCacheService {
  private readonly logger = new Logger(PermissionsCacheService.name);
  private readonly ttlSeconds: number;
  private lastLoggedAt = 0;

  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    environmentService: EnvironmentService
  ) {
    this.ttlSeconds = environmentService.getInt(
      'PERMISSIONS_CACHE_TTL_SECONDS',
      PERMISSIONS_CACHE_TTL_DEFAULT_SECONDS,
      1,
      PERMISSIONS_CACHE_TTL_MAX_SECONDS
    );
  }

  async get(userId: number): Promise<CachedPermissions | null> {
    try {
      const raw = await this.redis.get(this.keyOf(userId));
      return raw ? (JSON.parse(raw) as CachedPermissions) : null;
    } catch (error) {
      this.logFailure('read', error);
      return null;
    }
  }

  async set(userId: number, value: CachedPermissions): Promise<void> {
    try {
      await this.redis.set(this.keyOf(userId), JSON.stringify(value), 'EX', this.ttlSeconds);
    } catch (error) {
      this.logFailure('write', error);
    }
  }

  // The user's own permissions changed (overrides, role assignment).
  async invalidateUser(userId: number): Promise<void> {
    try {
      await this.redis.del(this.keyOf(userId));
    } catch (error) {
      this.logFailure('invalidate', error);
    }
  }

  // The permissions of a role changed: drops the entries of the users that have it. SCAN, never KEYS, so a large
  // keyspace does not block Redis; a project at scale can keep a set of user ids per role instead.
  async invalidateRole(roleId: number): Promise<void> {
    await this.deleteWhere((value) => value.roleId === roleId);
  }

  // The catalog changed (a workspace, action or permission): any user may be affected.
  async invalidateAll(): Promise<void> {
    await this.deleteWhere(() => true);
  }

  private async deleteWhere(matches: (value: CachedPermissions) => boolean): Promise<void> {
    try {
      let cursor = '0';
      do {
        const [next, keys] = await this.redis.scan(
          cursor,
          'MATCH',
          `${PERMISSIONS_CACHE_KEY_PREFIX}*`,
          'COUNT',
          PERMISSIONS_CACHE_SCAN_COUNT
        );
        cursor = next;
        if (keys.length === 0) continue;
        const values = await this.redis.mget(keys);
        const doomed = keys.filter((_, index) => {
          const raw = values[index];
          // An entry that vanished meanwhile needs nothing; one that cannot be read is dropped to be safe.
          if (!raw) return false;
          try {
            return matches(JSON.parse(raw) as CachedPermissions);
          } catch {
            return true;
          }
        });
        if (doomed.length > 0) await this.redis.del(...doomed);
      } while (cursor !== '0');
    } catch (error) {
      this.logFailure('invalidate', error);
    }
  }

  private keyOf(userId: number): string {
    return `${PERMISSIONS_CACHE_KEY_PREFIX}${userId}`;
  }

  private logFailure(operation: string, error: unknown): void {
    const now = Date.now();
    if (now - this.lastLoggedAt < PERMISSIONS_CACHE_LOG_INTERVAL_MS) return;
    this.lastLoggedAt = now;
    this.logger.error(`Permissions cache ${operation} failed; falling back to the database`, error);
  }
}
