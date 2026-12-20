// libraries
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { DataSource, QueryRunner } from 'typeorm';

// exceptions
import { AppException } from '../../common/exceptions/app.exception';

// repositories
import { UserPermissionOverrideRepository } from './repositories/user-permission-override.repository';

// services
import { PermissionService } from '../permission/permission.service';

// entities
import { UserPermissionOverrideEffect, UserPermissionOverrideEntity } from './entities/user-permission-override.entity';

// constant
import * as CONSTANTS_USER_PERMISSION_OVERRIDE_ERROR from './constants/user-permission-override.errors.json';

export interface PermissionKeyEffect {
  key: string;
  effect: UserPermissionOverrideEffect;
}

export interface OverrideInput {
  permissionId: number;
  effect: UserPermissionOverrideEffect;
}

@Injectable()
export class UserPermissionOverrideService {
  private readonly logger = new Logger(UserPermissionOverrideService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly userPermissionOverrideRepository: UserPermissionOverrideRepository,
    private readonly permissionService: PermissionService
  ) {}

  async findAllForUser(userId: number): Promise<UserPermissionOverrideEntity[]> {
    return await this.userPermissionOverrideRepository.findAll({ userId });
  }

  // The overrides that still take effect: their permission, workspace and action are active.
  async findActiveForUser(userId: number): Promise<UserPermissionOverrideEntity[]> {
    return await this.userPermissionOverrideRepository.findWithPermissionDetailsByUserId(userId);
  }

  // Resolves this user's overrides into "<workspaceKey>.<actionKey>" grant/revoke pairs, consumed by
  // the permissions guard (Flow 4) — no caching, resolved fresh from the database every call.
  async findKeyEffectsForUser(userId: number): Promise<PermissionKeyEffect[]> {
    const overrides = await this.findActiveForUser(userId);
    return overrides
      .filter((override) => override.permission?.workspace && override.permission.action)
      .map((override) => ({
        key: `${override.permission!.workspace!.key}.${override.permission!.action!.key}`,
        effect: override.effect,
      }));
  }

  // Full replace of the user's override set, same reasoning as se-21's UserPermissionService and
  // RoleService.assignPermissions: the caller always sends the complete desired set.
  // Accepts an externally-managed queryRunner (core/permissions-administration, Flow 5, shares one
  // across this call and UserService.updateRole) — when absent, this method owns its own transaction.
  async replaceForUser(
    userId: number,
    overrides: OverrideInput[],
    externalQueryRunner?: QueryRunner
  ): Promise<boolean> {
    const allExist = await this.permissionService.existsAll(overrides.map((override) => override.permissionId));
    if (!allExist) {
      throw new AppException(CONSTANTS_USER_PERMISSION_OVERRIDE_ERROR.invalidPermissionId, HttpStatus.BAD_REQUEST);
    }

    const queryRunner = externalQueryRunner ?? this.dataSource.createQueryRunner();
    const ownsTransaction = !externalQueryRunner;
    if (ownsTransaction) {
      await queryRunner.connect();
      await queryRunner.startTransaction();
    }
    try {
      await this.userPermissionOverrideRepository.delete({ userId }, queryRunner);
      if (overrides.length > 0) {
        await this.userPermissionOverrideRepository.createList(
          overrides.map(({ permissionId, effect }) => ({ userId, permissionId, effect })),
          queryRunner
        );
      }
      if (ownsTransaction) await queryRunner.commitTransaction();
      return true;
    } catch (error: unknown) {
      if (ownsTransaction) await queryRunner.rollbackTransaction();
      this.logger.error(error);
      throw error;
    } finally {
      if (ownsTransaction) await queryRunner.release();
    }
  }
}
