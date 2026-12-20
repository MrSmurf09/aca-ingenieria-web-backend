// libraries
import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

// repositories
import { BaseRepository } from '../../../common/repositories/base.repository';
import { UserPermissionOverrideEntity } from '../entities/user-permission-override.entity';

// dto
import { UserPermissionOverrideEntityDto } from '../dto/user-permission-override.entity.dto';

@Injectable()
export class UserPermissionOverrideRepository extends BaseRepository<
  UserPermissionOverrideEntity,
  UserPermissionOverrideEntityDto
> {
  constructor(dataSource: DataSource) {
    super(UserPermissionOverrideEntity, dataSource);
  }

  // Loads the permission -> workspace/action chain through the relations already declared on
  // UserPermissionOverrideEntity/PermissionEntity — used by the permissions resolver (Flow 4) to
  // turn a user's overrides into "<workspaceKey>.<actionKey>" grant/revoke pairs. Only active permissions
  // on an active workspace and action, same as RolePermissionRepository.
  async findWithPermissionDetailsByUserId(userId: number): Promise<UserPermissionOverrideEntity[]> {
    return await this.repository.find({
      where: { userId, permission: { isActive: true, workspace: { isActive: true }, action: { isActive: true } } },
      relations: { permission: { workspace: true, action: true } },
    });
  }
}
