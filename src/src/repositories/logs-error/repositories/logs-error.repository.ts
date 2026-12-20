// libraries
import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

// repositories
import { BaseRepository } from '../../../common/repositories/base.repository';
import { LogsErrorEntity } from '../entities/logs-error.entity';

// dto
import { LogsErrorEntityDto } from '../dto/logs-error.dto';

@Injectable()
export class LogsErrorRepository extends BaseRepository<LogsErrorEntity, LogsErrorEntityDto> {
  constructor(dataSource: DataSource) {
    super(LogsErrorEntity, dataSource);
  }
}
