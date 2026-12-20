// libraries
import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

// repositories
import { BaseRepository } from '../../../common/repositories/base.repository';
import { CodeSmsEntity } from '../entities/code-sms.entity';

// dto
import { CodeSmsEntityDto } from '../dto/code-sms.entity.dto';

@Injectable()
export class CodeSmsRepository extends BaseRepository<CodeSmsEntity, CodeSmsEntityDto> {
  constructor(dataSource: DataSource) {
    super(CodeSmsEntity, dataSource);
  }

  // Hard delete of the codes that expired before `cutoff`. Returns the count.
  async purgeExpiredBefore(cutoff: Date): Promise<number> {
    const result = await this.repository
      .createQueryBuilder()
      .delete()
      .where('"expiresAt" < :cutoff', { cutoff })
      .execute();
    return result.affected ?? 0;
  }
}
