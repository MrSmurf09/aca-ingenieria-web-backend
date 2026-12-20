// libraries
import { Injectable } from '@nestjs/common';
import { DataSource, QueryRunner } from 'typeorm';

// repositories
import { BaseRepository } from '../../../common/repositories/base.repository';
import { UserIdentityEntity } from '../entities/user-identity.entity';

// dto
import { UserIdentityEntityDto } from '../dto/user-identity.entity.dto';

@Injectable()
export class UserIdentityRepository extends BaseRepository<UserIdentityEntity, UserIdentityEntityDto> {
  constructor(dataSource: DataSource) {
    super(UserIdentityEntity, dataSource);
  }

  // INSERT ... ON CONFLICT DO NOTHING: two requests creating the same identity both succeed, one row remains.
  async insertIfMissing(
    data: Pick<UserIdentityEntity, 'userId' | 'provider' | 'providerUserId'>,
    queryRunner?: QueryRunner
  ): Promise<void> {
    const manager = queryRunner?.manager ?? this.repository.manager;
    await manager.createQueryBuilder().insert().into(UserIdentityEntity).values(data).orIgnore().execute();
  }
}
