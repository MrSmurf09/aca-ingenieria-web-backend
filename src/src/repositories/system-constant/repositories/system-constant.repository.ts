// libraries
import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

// repositories
import { BaseRepository } from '../../../common/repositories/base.repository';
import { SystemConstantEntity } from '../entities/system-constant.entity';

// dto
import { SystemConstantEntityDto } from '../dto/system-constant.entity.dto';

@Injectable()
export class SystemConstantRepository extends BaseRepository<SystemConstantEntity, SystemConstantEntityDto> {
  constructor(dataSource: DataSource) {
    super(SystemConstantEntity, dataSource);
  }
}
