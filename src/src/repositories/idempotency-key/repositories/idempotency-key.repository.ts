// libraries
import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

// repositories
import { BaseRepository } from '../../../common/repositories/base.repository';
import { IdempotencyKeyEntity } from '../entities/idempotency-key.entity';

type IdempotencyKeyCreate = Omit<IdempotencyKeyEntity, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>;

@Injectable()
export class IdempotencyKeyRepository extends BaseRepository<IdempotencyKeyEntity, IdempotencyKeyCreate> {
  constructor(dataSource: DataSource) {
    super(IdempotencyKeyEntity, dataSource);
  }

  // Hard delete: an expired key has no value. Returns the count.
  async purgeExpired(now: Date): Promise<number> {
    const result = await this.repository.createQueryBuilder().delete().where('"expiresAt" < :now', { now }).execute();
    return result.affected ?? 0;
  }
}
