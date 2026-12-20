// libraries
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';

// exceptions
import { AppException } from '../../common/exceptions/app.exception';

// services
import { PermissionsCacheService } from '../../common/service/permissions-cache.service';
import { UserService } from '../../repositories/user/user.service';
import { RoleService } from '../../repositories/role/role.service';
import { WorkspaceService } from '../../repositories/workspace/workspace.service';
import { PermissionService } from '../../repositories/permission/permission.service';
import { UserPermissionOverrideService } from '../../repositories/user-permission-override/user-permission-override.service';

// dto
import { AssignUserPermissionsDto } from './dto/permissions-administration.dto';

// interface
import { UserPermissionsDto, WorkspaceAdminTreeDto } from './permissions-administration.interface';

// constant
import * as CONSTANTS_PERMISSIONS_ADMIN_ERROR from './constants/permissions-administration.errors.json';

@Injectable()
export class PermissionsAdministrationService {
  private readonly logger = new Logger(PermissionsAdministrationService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly userService: UserService,
    private readonly roleService: RoleService,
    private readonly workspaceService: WorkspaceService,
    private readonly permissionService: PermissionService,
    private readonly userPermissionOverrideService: UserPermissionOverrideService,
    private readonly permissionsCacheService: PermissionsCacheService
  ) {}

  async getWorkspaceTree(): Promise<WorkspaceAdminTreeDto[]> {
    const tree = await this.workspaceService.getTree();
    const permissions = await this.permissionService.findAll({});

    const permissionsByWorkspaceId = new Map<number, WorkspaceAdminTreeDto['permissions']>();
    for (const permission of permissions) {
      const list = permissionsByWorkspaceId.get(permission.workspaceId) ?? [];
      list.push({
        permissionId: permission.id,
        actionKey: permission.action.key,
        actionLabel: permission.action.label,
      });
      permissionsByWorkspaceId.set(permission.workspaceId, list);
    }

    const attach = (nodes: typeof tree): WorkspaceAdminTreeDto[] =>
      nodes.map((node) => ({
        ...node,
        permissions: permissionsByWorkspaceId.get(node.id) ?? [],
        children: attach(node.children),
      }));
    return attach(tree);
  }

  async getUserPermissions(userId: number): Promise<UserPermissionsDto> {
    const user = await this.findUserOrThrow(userId);
    const roleId = user.roleId ?? null;
    const roleKey = roleId ? (await this.roleService.findOne(roleId)).key : null;
    const roleIds = roleId ? await this.roleService.getPermissionIdsForRole(roleId) : [];
    const overrides = await this.userPermissionOverrideService.findAllForUser(userId);
    // Every override is returned (the editor replaces the whole set), but only active ones count, as in the guard.
    const activeOverrides = await this.userPermissionOverrideService.findActiveForUser(userId);

    const effective = new Set(roleIds);
    for (const override of activeOverrides) {
      if (override.effect === 'grant') effective.add(override.permissionId);
      else effective.delete(override.permissionId);
    }

    return {
      roleId,
      roleKey,
      effectivePermissionIds: [...effective],
      overrides: overrides.map(({ permissionId, effect }) => ({ permissionId, effect })),
    };
  }

  // Full replace of both the user's role and their override set, in one transaction shared across
  // UserService.updateRole and UserPermissionOverrideService.replaceForUser.
  async assignUserPermissions(userId: number, dto: AssignUserPermissionsDto): Promise<boolean> {
    await this.findUserOrThrow(userId);
    const roleExists = await this.roleService.exists(dto.roleId);
    if (!roleExists) throw new AppException(CONSTANTS_PERMISSIONS_ADMIN_ERROR.invalidRoleId, HttpStatus.BAD_REQUEST);

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    try {
      await this.userService.updateRole(userId, dto.roleId, queryRunner);
      await this.userPermissionOverrideService.replaceForUser(userId, dto.overrides, queryRunner);
      await queryRunner.commitTransaction();
      await this.permissionsCacheService.invalidateUser(userId);
      return true;
    } catch (error: unknown) {
      await queryRunner.rollbackTransaction();
      this.logger.error(error);
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  private async findUserOrThrow(userId: number) {
    const user = await this.userService.findById(userId);
    if (!user) throw new AppException(CONSTANTS_PERMISSIONS_ADMIN_ERROR.userNotFound, HttpStatus.NOT_FOUND);
    return user;
  }
}
