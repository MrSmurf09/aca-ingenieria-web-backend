// libraries
import { Injectable } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';

// constants
import { IDEMPOTENCY_KEY_TTL_SECONDS } from '../../common/constants/global/idempotency.constants';

// idempotency
import { IdempotencyBegin, IdempotencyEntry, IdempotencyStore } from '../../common/idempotency/idempotency.store';

// repositories
import { IdempotencyKeyRepository } from './repositories/idempotency-key.repository';

const KEY_TTL_MS = IDEMPOTENCY_KEY_TTL_SECONDS * 1000;
const UNIQUE_VIOLATION = '23505';

// PostgreSQL store of the idempotency keys. The unique (userId, key) index decides concurrent requests: only one
// insert wins, the others read what it left.
@Injectable()
export class IdempotencyKeyService implements IdempotencyStore {
  constructor(private readonly idempotencyKeyRepository: IdempotencyKeyRepository) {}

  async begin(entry: IdempotencyEntry): Promise<IdempotencyBegin> {
    // Twice: the second pass runs after finding an expired key and deleting it.
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await this.idempotencyKeyRepository.create({
          ...entry,
          status: 'in_progress',
          responseStatus: null,
          responseBody: null,
          expiresAt: new Date(Date.now() + KEY_TTL_MS),
        });
        return { kind: 'new' };
      } catch (error: unknown) {
        if (!this.isUniqueViolation(error)) throw error;
      }

      const stored = await this.idempotencyKeyRepository.findById({ userId: entry.userId, key: entry.key });
      if (!stored) continue;
      if (stored.expiresAt.getTime() <= Date.now()) {
        await this.idempotencyKeyRepository.delete({ id: stored.id });
        continue;
      }
      if (stored.method !== entry.method || stored.path !== entry.path || stored.requestHash !== entry.requestHash) {
        return { kind: 'mismatch' };
      }
      if (stored.status === 'in_progress') return { kind: 'in_progress' };
      return { kind: 'replay', status: stored.responseStatus ?? 200, body: stored.responseBody };
    }
    return { kind: 'in_progress' };
  }

  async complete(userId: number, key: string, status: number, body: unknown): Promise<void> {
    await this.idempotencyKeyRepository.updateById(
      { userId, key },
      { status: 'done', responseStatus: status, responseBody: (body ?? null) as object }
    );
  }

  async release(userId: number, key: string): Promise<void> {
    await this.idempotencyKeyRepository.delete({ userId, key });
  }

  async purgeExpired(): Promise<number> {
    return await this.idempotencyKeyRepository.purgeExpired(new Date());
  }

  private isUniqueViolation(error: unknown): boolean {
    return error instanceof QueryFailedError && (error.driverError as { code?: string }).code === UNIQUE_VIOLATION;
  }
}
