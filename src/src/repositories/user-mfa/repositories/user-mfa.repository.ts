// libraries
import { Injectable } from '@nestjs/common';
import { DataSource, IsNull, Not, QueryRunner } from 'typeorm';

// repositories
import { BaseRepository } from '../../../common/repositories/base.repository';
import { UserMfaEntity } from '../entities/user-mfa.entity';

// dto
import { UserMfaEntityDto } from '../dto/user-mfa.entity.dto';

@Injectable()
export class UserMfaRepository extends BaseRepository<UserMfaEntity, UserMfaEntityDto> {
  constructor(dataSource: DataSource) {
    super(UserMfaEntity, dataSource);
  }

  // Atomic: of two requests with the same code only one moves the step forward and gets `true`.
  async acceptStep(userId: number, step: number): Promise<boolean> {
    const result = await this.repository
      .createQueryBuilder()
      .update()
      .set({ lastUsedStep: String(step) })
      .where(
        '"userId" = :userId AND "confirmedAt" IS NOT NULL AND ("lastUsedStep" IS NULL OR "lastUsedStep" < :step)',
        {
          userId,
          step,
        }
      )
      .execute();
    return (result.affected ?? 0) === 1;
  }

  // Activates the pending setup. Only a pending row can be confirmed, and only once.
  async confirm(userId: number, step: number, queryRunner: QueryRunner): Promise<boolean> {
    const result = await queryRunner.manager
      .getRepository(UserMfaEntity)
      .update({ userId, confirmedAt: IsNull() }, { confirmedAt: new Date(), lastUsedStep: String(step) });
    return (result.affected ?? 0) === 1;
  }

  // A setup that was never confirmed is replaced by the next one.
  async deletePending(userId: number): Promise<void> {
    await this.repository.delete({ userId, confirmedAt: IsNull() });
  }

  async isConfirmed(userId: number): Promise<boolean> {
    return (await this.repository.countBy({ userId, confirmedAt: Not(IsNull()) })) > 0;
  }

  async hasPending(userId: number): Promise<boolean> {
    return (await this.repository.countBy({ userId, confirmedAt: IsNull() })) > 0;
  }
}
