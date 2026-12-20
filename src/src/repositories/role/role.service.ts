// libraries
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { DataSource, QueryFailedError } from 'typeorm';

// exceptions
import { AppException } from '../../common/exceptions/app.exception';

// repositories
import { RoleRepository } from './repositories/role.repository';
import { RolePermissionRepository } from '../role-permission/repositories/role-permission.repository';

// services
import { PermissionsCacheService } from '../../common/service/permissions-cache.service';
import { PermissionService } from '../permission/permission.service';

// entities
import { RoleEntity } from './entities/role.entity';

// dto
import { CreateRoleDto, RoleResponseDto, UpdateRoleDto } from './dto/role.controller.dto';

// constant
import * as CONSTANTS_ROLE_ERROR from './constants/role.errors.json';

// PostgreSQL error code for unique_violation
const UNIQUE_VIOLATION = '23505';

@Injectable()
export class RoleService {
  private readonly logger = new Logger(RoleService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly roleRepository: RoleRepository,
    private readonly rolePermissionRepository: RolePermissionRepository,
    private readonly permissionService: PermissionService,
    private readonly permissionsCacheService: PermissionsCacheService
  ) {}

  async create(createRoleDto: CreateRoleDto): Promise<RoleEntity> {
    await this.assertKeyUnique(createRoleDto.key);
    try {
      return await this.roleRepository.create(createRoleDto);
    } catch (error: unknown) {
      this.throwIfUniqueViolation(error);
      throw error;
    }
  }

  async findAll(): Promise<RoleResponseDto[]> {
    const roles = await this.roleRepository.findAll({});
    const rolePermissions = await Promise.all(
      roles.map((role) => this.rolePermissionRepository.findAll({ roleId: role.id }))
    );
    return roles.map((role, index) => ({
      ...role,
      permissionIds: (rolePermissions[index] ?? []).map((rolePermission) => rolePermission.permissionId),
    }));
  }

  async findOne(id: number): Promise<RoleEntity> {
    const role = await this.roleRepository.findById({ id });
    if (!role) throw new AppException(CONSTANTS_ROLE_ERROR.notFound, HttpStatus.NOT_FOUND);
    return role;
  }

  // For other modules (e.g. `user`, validating a roleId) to check existence without importing this
  // module's repository, per the one-way dependency rule.
  async exists(id: number): Promise<boolean> {
    return (await this.roleRepository.findById({ id })) !== null;
  }

  async update(updateRoleDto: UpdateRoleDto): Promise<boolean> {
    const { id, ...data } = updateRoleDto;
    await this.findOne(id);
    await this.roleRepository.updateById({ id }, data);
    return true;
  }

  // Permission IDs for a role — used by core/permissions-administration (Flow 5) to build a user's
  // effective permission set as IDs, the shape the admin UI's checkbox tree actually keys on. Active
  // permissions only, the same set the guard resolves (getPermissionKeysForRole).
  async getPermissionIdsForRole(roleId: number): Promise<number[]> {
    const rolePermissions = await this.rolePermissionRepository.findWithPermissionDetailsByRoleId(roleId);
    return rolePermissions.map((rolePermission) => rolePermission.permissionId);
  }

  // Resolves this role's effective permission keys ("<workspaceKey>.<actionKey>"), consumed by
  // the permissions guard (Flow 4) — no caching, resolved fresh from the database every call.
  async getPermissionKeysForRole(roleId: number): Promise<string[]> {
    const rolePermissions = await this.rolePermissionRepository.findWithPermissionDetailsByRoleId(roleId);
    return rolePermissions
      .filter((rolePermission) => rolePermission.permission?.workspace && rolePermission.permission.action)
      .map(
        (rolePermission) => `${rolePermission.permission!.workspace!.key}.${rolePermission.permission!.action!.key}`
      );
  }

  // Full replace of the role's permission set, same reasoning as se-21's UserPermissionService: the
  // caller always sends the complete desired set, not an incremental add/remove.
  async assignPermissions(roleId: number, permissionIds: number[]): Promise<boolean> {
    await this.findOne(roleId);
    const allExist = await this.permissionService.existsAll(permissionIds);
    if (!allExist) throw new AppException(CONSTANTS_ROLE_ERROR.invalidPermissionId, HttpStatus.BAD_REQUEST);

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    try {
      await this.rolePermissionRepository.delete({ roleId }, queryRunner);
      if (permissionIds.length > 0) {
        await this.rolePermissionRepository.createList(
          permissionIds.map((permissionId) => ({ roleId, permissionId })),
          queryRunner
        );
      }
      await queryRunner.commitTransaction();
      // After the commit: invalidating earlier would let a concurrent request cache the old set again.
      await this.permissionsCacheService.invalidateRole(roleId);
      return true;
    } catch (error: unknown) {
      await queryRunner.rollbackTransaction();
      this.logger.error(error);
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  private async assertKeyUnique(key: string): Promise<void> {
    const existing = await this.roleRepository.find().where('key = :key', { key }).getOne();
    if (existing) throw new AppException(CONSTANTS_ROLE_ERROR.keyAlreadyExists, HttpStatus.CONFLICT);
  }

  private throwIfUniqueViolation(error: unknown): void {
    if (!(error instanceof QueryFailedError)) return;
    const { code } = error.driverError as { code?: string };
    if (code !== UNIQUE_VIOLATION) return;
    throw new AppException(CONSTANTS_ROLE_ERROR.keyAlreadyExists, HttpStatus.CONFLICT);
  }
}
