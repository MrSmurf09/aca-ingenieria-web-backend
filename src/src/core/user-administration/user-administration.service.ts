// libraries
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';

// exceptions
import { AppException } from '../../common/exceptions/app.exception';

// services
import { ArgonService } from '../../common/service/argon2.service';
import { AccountActivationService } from '../account-activation/account-activation.service';
import { UserService } from '../../repositories/user/user.service';
import { RoleService } from '../../repositories/role/role.service';
import { ApartmentResidentService } from '../../repositories/apartment-resident/apartment-resident.service';
import { RefreshTokenService } from '../../repositories/refresh-token/refresh-token.service';
import { PermissionsCacheService } from '../../common/service/permissions-cache.service';
import { PermissionsResolverService } from '../permissions-resolver/permissions-resolver.service';

// dto
import { CreatedUserResponseDto, CreateUserDto, TemporaryPasswordResponseDto } from './dto/user-administration.dto';

// utils
import { generateTemporaryPassword } from '../../common/utils/temporary-password';

// constant
import * as CONSTANTS_USER_ERROR from '../../repositories/user/constants/user.errors.json';
import { ADMIN_ROLE_KEY } from '../../common/constants/global/role-keys.constants';
import * as WORKSPACE_KEY from '../../common/constants/global/workspace-keys.json';
import * as ACTION_KEY from '../../common/constants/global/action-keys.json';
import * as CONSTANTS_PERMISSIONS_ADMIN_ERROR from '../permissions-administration/constants/permissions-administration.errors.json';

@Injectable()
export class UserAdministrationService {
  private readonly logger = new Logger(UserAdministrationService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly userService: UserService,
    private readonly roleService: RoleService,
    private readonly argonService: ArgonService,
    private readonly refreshTokenService: RefreshTokenService,
    private readonly apartmentResidentService: ApartmentResidentService,
    private readonly accountActivationService: AccountActivationService,
    private readonly permissionsCacheService: PermissionsCacheService,
    private readonly permissionsResolverService: PermissionsResolverService
  ) {}

  // The account is born with its role and a password nobody knows (the server generates one and keeps only its hash),
  // pending activation. The welcome email carries the link where the person chooses theirs; the administrator's backups
  // are `resendActivation` and `generateTemporaryPassword`. The row is one INSERT, so it is atomic by itself.
  async createUser(createUserDto: CreateUserDto, actorId: number): Promise<CreatedUserResponseDto> {
    if (!(await this.roleService.exists(createUserDto.roleId))) {
      throw new AppException(CONSTANTS_PERMISSIONS_ADMIN_ERROR.invalidRoleId, HttpStatus.BAD_REQUEST);
    }
    await this.assertCanAssignRole(createUserDto.roleId, actorId);
    const user = await this.userService.createForAdmin({
      ...createUserDto,
      passwordHash: await this.argonService.hashPassword(generateTemporaryPassword()),
    });
    await this.permissionsCacheService.invalidateUser(user.id);
    await this.accountActivationService.invite(user);
    return { id: user.id };
  }

  async resendActivation(userId: number, actorId: number): Promise<boolean> {
    await this.assertCanActOn(userId, actorId);
    return this.accountActivationService.resend(userId);
  }

  // A temporary password lets whoever holds it sign in as that account, so the actor must already hold everything the
  // account can do: otherwise a pending administrator could be taken over by someone with only USERS_ADMINISTRATION.CREATE.
  async generateTemporaryPassword(userId: number, actorId: number): Promise<TemporaryPasswordResponseDto> {
    await this.assertCanActOn(userId, actorId);
    return { temporaryPassword: await this.accountActivationService.generateTemporaryPassword(userId) };
  }

  // Same rule as assigning a role, applied to the target's effective permissions (role plus overrides): the answer never
  // says which ones. An account that does not exist is a 404, as everywhere else.
  private async assertCanActOn(targetId: number, actorId: number): Promise<void> {
    await this.userService.findOneOrThrow(targetId);
    const actorKeys = await this.permissionsResolverService.getEffectivePermissionKeys(actorId);
    if (actorKeys.has(`${WORKSPACE_KEY.PERMISSIONS_ADMINISTRATION}.${ACTION_KEY.MANAGE}`)) return;
    const targetKeys = await this.permissionsResolverService.getEffectivePermissionKeys(targetId);
    if (![...targetKeys].every((key) => actorKeys.has(key))) {
      throw new AppException(CONSTANTS_USER_ERROR.cannotAssignRole, HttpStatus.FORBIDDEN);
    }
  }

  // Anti privilege escalation: PERMISSIONS_ADMINISTRATION.MANAGE assigns any role; anyone else only a role whose
  // permissions are all among their own effective ones. The answer never says which permissions the role has.
  private async assertCanAssignRole(roleId: number, actorId: number): Promise<void> {
    const actorKeys = await this.permissionsResolverService.getEffectivePermissionKeys(actorId);
    if (actorKeys.has(`${WORKSPACE_KEY.PERMISSIONS_ADMINISTRATION}.${ACTION_KEY.MANAGE}`)) return;
    const roleKeys = await this.roleService.getPermissionKeysForRole(roleId);
    if (!roleKeys.every((key) => actorKeys.has(key))) {
      throw new AppException(CONSTANTS_USER_ERROR.cannotAssignRole, HttpStatus.FORBIDDEN);
    }
  }

  // Soft delete. It refuses your own account and the last active administrator; the administrators are locked inside
  // the transaction, so two deletes racing for the last two cannot both pass. Sessions and cache are closed after the
  // commit: the access token already fails because `find*` skips soft-deleted rows.
  async deleteUser(id: number, actorId: number): Promise<boolean> {
    await this.userService.findOneOrThrow(id);
    if (id === actorId) throw new AppException(CONSTANTS_USER_ERROR.cannotDeleteSelf, HttpStatus.CONFLICT);

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    try {
      const administrators = await this.userService.lockActiveIdsByRoleKey(ADMIN_ROLE_KEY, queryRunner);
      if (administrators.includes(id) && administrators.length <= 1) {
        throw new AppException(CONSTANTS_USER_ERROR.cannotDeleteLastAdmin, HttpStatus.CONFLICT);
      }
      await this.userService.softDelete(id, queryRunner);
      await queryRunner.commitTransaction();
    } catch (error: unknown) {
      await queryRunner.rollbackTransaction();
      if (!(error instanceof AppException)) this.logger.error(error);
      throw error;
    } finally {
      await queryRunner.release();
    }

    await this.refreshTokenService.revokeAllForUser(id);
    await this.apartmentResidentService.unassignAllForUser(id);
    await this.permissionsCacheService.invalidateUser(id);
    return true;
  }
}
