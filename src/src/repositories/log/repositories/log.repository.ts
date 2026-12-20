// libraries
import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

// repositories
import { BaseRepository } from '../../../common/repositories/base.repository';
import { LogEntity } from '../entities/log.entity';

// dto
import { LogEntityDto } from '../dto/log.dto';

@Injectable()
export class LogRepository extends BaseRepository<LogEntity, LogEntityDto> {
  constructor(dataSource: DataSource) {
    super(LogEntity, dataSource);
  }
}
