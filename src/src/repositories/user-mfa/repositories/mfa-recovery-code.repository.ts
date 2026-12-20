// libraries
import { Injectable } from '@nestjs/common';
import { DataSource, IsNull } from 'typeorm';

// repositories
import { BaseRepository } from '../../../common/repositories/base.repository';
import { MfaRecoveryCodeEntity } from '../entities/mfa-recovery-code.entity';

// dto
import { MfaRecoveryCodeEntityDto } from '../dto/mfa-recovery-code.entity.dto';

@Injectable()
export class MfaRecoveryCodeRepository extends BaseRepository<MfaRecoveryCodeEntity, MfaRecoveryCodeEntityDto> {
  constructor(dataSource: DataSource) {
    super(MfaRecoveryCodeEntity, dataSource);
  }

  // At most one row: the lookup value is a keyed hash of the code, so a miss costs no Argon2 work at all.
  findUnusedByLookup(userId: number, lookupHash: string): Promise<MfaRecoveryCodeEntity | null> {
    return this.repository.findOne({ where: { userId, lookupHash, usedAt: IsNull() } });
  }

  countUnused(userId: number): Promise<number> {
    return this.repository.countBy({ userId, usedAt: IsNull() });
  }

  // Atomic: of two requests with the same code only one gets `true`.
  async markUsed(id: number): Promise<boolean> {
    const result = await this.repository.update({ id, usedAt: IsNull() }, { usedAt: new Date() });
    return (result.affected ?? 0) === 1;
  }
}
