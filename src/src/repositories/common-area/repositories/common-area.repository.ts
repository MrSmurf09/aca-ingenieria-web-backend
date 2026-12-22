// libraries
import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

// repositories
import { BaseRepository } from '../../../common/repositories/base.repository';

// entities
import { CommonAreaEntity } from '../entities/common-area.entity';

@Injectable()
export class CommonAreaRepository extends BaseRepository<CommonAreaEntity, Partial<CommonAreaEntity>> {
  constructor(dataSource: DataSource) {
    super(CommonAreaEntity, dataSource);
  }
}
