// libraries
import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

// repositories
import { BaseRepository } from '../../../common/repositories/base.repository';
import { RolePermissionEntity } from '../entities/role-permission.entity';

// dto
import { RolePermissionEntityDto } from '../dto/role-permission.entity.dto';

@Injectable()
export class RolePermissionRepository extends BaseRepository<RolePermissionEntity, RolePermissionEntityDto> {
  constructor(dataSource: DataSource) {
    super(RolePermissionEntity, dataSource);
  }

  // Loads the permission -> workspace/action chain through the relations already declared on
  // RolePermissionEntity/PermissionEntity (schema-level joins, not a cross-module service call) —
  // used by RoleService.getPermissionKeysForRole() to resolve a role's "<workspaceKey>.<actionKey>" set.
  // Only active permissions on an active workspace and action: catalog removals are soft deletes, and a
  // removed permission must stop granting access.
  async findWithPermissionDetailsByRoleId(roleId: number): Promise<RolePermissionEntity[]> {
    return await this.repository.find({
      where: { roleId, permission: { isActive: true, workspace: { isActive: true }, action: { isActive: true } } },
      relations: { permission: { workspace: true, action: true } },
    });
  }
}
