// libraries
import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

// repositories
import { BaseRepository } from '../../../common/repositories/base.repository';
import { ActionEntity } from '../entities/action.entity';

// dto
import { ActionEntityDto } from '../dto/action.entity.dto';

@Injectable()
export class ActionRepository extends BaseRepository<ActionEntity, ActionEntityDto> {
  constructor(dataSource: DataSource) {
    super(ActionEntity, dataSource);
  }
}
