// libraries
import { Injectable } from '@nestjs/common';
import { DataSource, FindOptionsWhere } from 'typeorm';

// repositories
import { BaseRepository } from '../../../common/repositories/base.repository';
import { PermissionEntity } from '../entities/permission.entity';

// entities
import { WorkspaceEntity } from '../../workspace/entities/workspace.entity';
import { ActionEntity } from '../../action/entities/action.entity';

// dto
import { PermissionEntityDto } from '../dto/permission.entity.dto';

// Both relations are always present at runtime: `relations: ['workspace', 'action']` below loads them,
// and both FKs are NOT NULL, so this narrows the entity's optional relations to required for callers.
export type PermissionWithRelations = PermissionEntity & { workspace: WorkspaceEntity; action: ActionEntity };

@Injectable()
export class PermissionRepository extends BaseRepository<PermissionEntity, PermissionEntityDto> {
  constructor(dataSource: DataSource) {
    super(PermissionEntity, dataSource);
  }

  // BaseRepository.findAll() has no `relations` option; the catalog listing needs the
  // nested workspace/action for the admin UI's permission matrix, so this loads them explicitly.
  async findAllWithRelations(where: FindOptionsWhere<PermissionEntity>): Promise<PermissionWithRelations[]> {
    return (await this.repository.find({
      where,
      relations: { workspace: true, action: true },
    })) as PermissionWithRelations[];
  }
}
