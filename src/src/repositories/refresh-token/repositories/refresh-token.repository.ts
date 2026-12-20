// libraries
import { Injectable } from '@nestjs/common';
import { DataSource, IsNull } from 'typeorm';

// repositories
import { BaseRepository } from '../../../common/repositories/base.repository';
import { RefreshTokenEntity } from '../entities/refresh-token.entity';

// dto
import { RefreshTokenEntityDto } from '../dto/refresh-token.entity.dto';

@Injectable()
export class RefreshTokenRepository extends BaseRepository<RefreshTokenEntity, RefreshTokenEntityDto> {
  constructor(dataSource: DataSource) {
    super(RefreshTokenEntity, dataSource);
  }

  // Atomic: of two concurrent requests with the same token only one gets `true`.
  async revokeIfActive(id: number, replacedBy: number | null): Promise<boolean> {
    const result = await this.repository.update({ id, revokedAt: IsNull() }, { revokedAt: new Date(), replacedBy });
    return (result.affected ?? 0) === 1;
  }

  async revokeFamily(familyId: string): Promise<void> {
    await this.repository.update({ familyId, revokedAt: IsNull() }, { revokedAt: new Date() });
  }

  // Hard delete: tokens that expired or were revoked before `cutoff` are of no use to anyone. Returns the count.
  async purgeOlderThan(cutoff: Date): Promise<number> {
    const result = await this.repository
      .createQueryBuilder()
      .delete()
      .where('"expiresAt" < :cutoff OR "revokedAt" < :cutoff', { cutoff })
      .execute();
    return result.affected ?? 0;
  }

  async revokeAllForUser(userId: number): Promise<void> {
    await this.repository.update({ userId, revokedAt: IsNull() }, { revokedAt: new Date() });
  }
}
