// libraries
import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

// repositories
import { BaseRepository } from '../../../common/repositories/base.repository';
import { RoleEntity } from '../entities/role.entity';

// dto
import { RoleEntityDto } from '../dto/role.entity.dto';

@Injectable()
export class RoleRepository extends BaseRepository<RoleEntity, RoleEntityDto> {
  constructor(dataSource: DataSource) {
    super(RoleEntity, dataSource);
  }
}
