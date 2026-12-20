// libraries
import { HttpStatus, Injectable } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';

// exceptions
import { AppException } from '../../common/exceptions/app.exception';

// repositories
import { PermissionRepository, PermissionWithRelations } from './repositories/permission.repository';

// services
import { PermissionsCacheService } from '../../common/service/permissions-cache.service';
import { WorkspaceService } from '../workspace/workspace.service';
import { ActionService } from '../action/action.service';

// entities
import { PermissionEntity } from './entities/permission.entity';

// dto
import { CreatePermissionDto, FindAllPermissionDto } from './dto/permission.controller.dto';

// constant
import * as CONSTANTS_PERMISSION_ERROR from './constants/permission.errors.json';

// PostgreSQL error code for unique_violation
const UNIQUE_VIOLATION = '23505';

@Injectable()
export class PermissionService {
  constructor(
    private readonly permissionRepository: PermissionRepository,
    private readonly workspaceService: WorkspaceService,
    private readonly actionService: ActionService,
    private readonly permissionsCacheService: PermissionsCacheService
  ) {}

  async create(createPermissionDto: CreatePermissionDto): Promise<PermissionEntity> {
    const { workspaceId, actionId } = createPermissionDto;
    await this.assertWorkspaceAndActionExist(workspaceId, actionId);

    // A removed pair is reactivated, not duplicated: same id, so the role grants and user overrides on it
    // come back (the catalog matrix unchecks a cell with remove() and checks it again with create()).
    const [existing] = await this.permissionRepository.findAll({ workspaceId, actionId });
    if (existing?.isActive) {
      throw new AppException(CONSTANTS_PERMISSION_ERROR.combinationAlreadyExists, HttpStatus.CONFLICT);
    }
    if (existing) {
      await this.permissionRepository.updateById({ id: existing.id }, { isActive: true });
      // The grants and overrides on this id count again.
      await this.permissionsCacheService.invalidateAll();
      return { ...existing, isActive: true };
    }

    try {
      return await this.permissionRepository.create(createPermissionDto);
    } catch (error: unknown) {
      this.throwIfUniqueViolation(error);
      throw error;
    }
  }

  async findAll(findAllPermissionDto: FindAllPermissionDto): Promise<PermissionWithRelations[]> {
    return await this.permissionRepository.findAllWithRelations(findAllPermissionDto);
  }

  async findOne(id: number): Promise<PermissionEntity> {
    const permission = await this.permissionRepository.findById({ id });
    if (!permission) throw new AppException(CONSTANTS_PERMISSION_ERROR.notFound, HttpStatus.NOT_FOUND);
    return permission;
  }

  // For other modules (e.g. `role`, validating AssignRolePermissionsDto.permissionIds) to check a batch
  // of IDs without importing this module's repository, per the one-way dependency rule.
  async existsAll(ids: number[]): Promise<boolean> {
    if (ids.length === 0) return true;
    const found = await this.permissionRepository.findAll(ids.map((id) => ({ id })));
    return found.length === new Set(ids).size;
  }

  // Soft delete only: `role_permission` and `user_permission_override` (Flows 2/3) will reference this
  // table. The "still in use" guard (PERMISSION-004) is added once those entities exist.
  async remove(id: number): Promise<boolean> {
    await this.findOne(id);
    await this.permissionRepository.updateById({ id }, { isActive: false });
    await this.permissionsCacheService.invalidateAll();
    return true;
  }

  private async assertWorkspaceAndActionExist(workspaceId: number, actionId: number): Promise<void> {
    const [workspaceExists, actionExists] = await Promise.all([
      this.workspaceService.exists(workspaceId),
      this.actionService.exists(actionId),
    ]);
    if (!workspaceExists || !actionExists) {
      throw new AppException(CONSTANTS_PERMISSION_ERROR.workspaceOrActionNotFound, HttpStatus.BAD_REQUEST);
    }
  }

  private throwIfUniqueViolation(error: unknown): void {
    if (!(error instanceof QueryFailedError)) return;
    const { code } = error.driverError as { code?: string };
    if (code !== UNIQUE_VIOLATION) return;
    throw new AppException(CONSTANTS_PERMISSION_ERROR.combinationAlreadyExists, HttpStatus.CONFLICT);
  }
}
