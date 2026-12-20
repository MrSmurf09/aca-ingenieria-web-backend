// libraries
import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

// repositories
import { BaseRepository } from '../../../common/repositories/base.repository';
import { WorkspaceEntity } from '../entities/workspace.entity';

// dto
import { WorkspaceEntityDto } from '../dto/workspace.entity.dto';

@Injectable()
export class WorkspaceRepository extends BaseRepository<WorkspaceEntity, WorkspaceEntityDto> {
  constructor(dataSource: DataSource) {
    super(WorkspaceEntity, dataSource);
  }
}
