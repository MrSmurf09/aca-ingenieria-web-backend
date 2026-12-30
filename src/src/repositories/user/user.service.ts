// libraries
import { HttpStatus, Injectable } from '@nestjs/common';
import { DataSource, QueryFailedError, QueryRunner } from 'typeorm';

// exceptions
import { AppException } from '../../common/exceptions/app.exception';

// services
import { LoginLockoutService } from './services/login-lockout.service';
import { UserIdentityService } from '../user-identity/user-identity.service';

// repositories
import { UserRepository } from './repositories/user.repository';

// entities
import { UserEntity } from './entities/user.entity';

// dto
import {
  AdminUpdateUserDto,
  MyProfileDto,
  UpdateUserDto,
  ListUsersQueryDto,
  UserListItemDto,
} from './dto/user.controller.dto';
import { PaginatedResponseDto } from '../../common/dto/pagination.dto';

// constant
import * as CONSTANTS_USER_ERROR from './constants/user.errors.json';

// PostgreSQL error code for unique_violation
const UNIQUE_VIOLATION = '23505';

@Injectable()
export class UserService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly userRepository: UserRepository,
    private readonly loginLockoutService: LoginLockoutService,
    private readonly userIdentityService: UserIdentityService
  ) {}

  // Created by an administrator with a role and a temporary password (the caller generates and hashes it): the user
  // must replace it at the first login. Uniqueness is checked here so the answer is a friendly 409. The user and its
  // password identity are written in one transaction: a failure leaves neither, never an account without identity.
  async createForAdmin(input: {
    name: string;
    nickName: string;
    email: string;
    roleId: number;
    passwordHash: string;
  }): Promise<UserEntity> {
    const { passwordHash, ...data } = input;
    await this.assertUnique(data);
    // Not a literal passed straight to `create`: its parameter is the entity DTO, which has neither the role nor the flag.
    const row = { ...data, password: passwordHash, mustChangePassword: true };
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    try {
      const user = await this.userRepository.create(row, queryRunner);
      // Every account is born with its password identity (see UserIdentityService).
      await this.userIdentityService.ensurePassword(user.id, queryRunner);
      await queryRunner.commitTransaction();
      return user;
    } catch (error: unknown) {
      await queryRunner.rollbackTransaction();
      // After the rollback, so the 409 mapping never runs inside an aborted transaction.
      this.throwIfUniqueViolation(error);
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  // Never touches the password: changing it must check the current one and close every session,
  // which only AuthenticationService.changePassword / recoverPassword do.
  async updateUser(id: number, updateUserDto: UpdateUserDto): Promise<boolean> {
    await this.assertUnique(updateUserDto, id);
    try {
      await this.userRepository.updateById({ id }, { ...updateUserDto });
    } catch (error: unknown) {
      this.throwIfUniqueViolation(error);
      throw error;
    }
    return true;
  }

  // Friendly 409 before touching the database; excludeId lets a user keep their own email / nickname on update.
  private async assertUnique({ email, nickName }: { email?: string; nickName?: string }, excludeId?: number) {
    if (!email && !nickName) return;

    const builder = this.userRepository.find();
    if (email && nickName) builder.where('(email = :email OR "nickName" = :nickName)', { email, nickName });
    else if (email) builder.where('email = :email', { email });
    else builder.where('"nickName" = :nickName', { nickName });
    if (excludeId !== undefined) builder.andWhere('id != :excludeId', { excludeId });

    const existing = await builder.getMany();
    if (existing.some((user) => user.email === email)) {
      throw new AppException(CONSTANTS_USER_ERROR.emailAlreadyExists, HttpStatus.CONFLICT);
    }
    if (existing.some((user) => user.nickName === nickName)) {
      throw new AppException(CONSTANTS_USER_ERROR.nickNameAlreadyExists, HttpStatus.CONFLICT);
    }
  }

  // Two simultaneous requests can both pass assertUnique; the database constraint is the final guard.
  private throwIfUniqueViolation(error: unknown): void {
    if (!(error instanceof QueryFailedError)) return;
    const { code, constraint, detail } = error.driverError as { code?: string; constraint?: string; detail?: string };
    if (code !== UNIQUE_VIOLATION) return;

    const source = `${constraint ?? ''} ${detail ?? ''}`.toLowerCase();
    throw new AppException(
      source.includes('nickname')
        ? CONSTANTS_USER_ERROR.nickNameAlreadyExists
        : CONSTANTS_USER_ERROR.emailAlreadyExists,
      HttpStatus.CONFLICT
    );
  }

  findByEmail(email: string) {
    return this.userRepository.find().where({ email }).getOne();
  }

  async findNamesByIds(ids: number[]): Promise<Map<number, string>> {
    const users = await this.userRepository.findNamesByIds([...new Set(ids)]);
    return new Map(users.map(({ id, name }) => [id, name]));
  }

  findById(id: number) {
    return this.userRepository.findById({ id });
  }

  async updatePassword(id: number, passwordEncrypt: string): Promise<void> {
    await this.userRepository.updateById({ id }, { password: passwordEncrypt });
  }

  // The user picked a new password (change or recover): that ends the forced change of a temporary one. Kept apart from
  // updatePassword, which also runs for the transparent rehash at login and must never clear the flag.
  async setChosenPassword(id: number, passwordEncrypt: string): Promise<void> {
    await this.userRepository.updateById({ id }, { password: passwordEncrypt, mustChangePassword: false });
  }

  // Both only while the account is still pending (see UserRepository.updateIfPending); false when it already is not.
  setChosenPasswordIfPending(id: number, passwordEncrypt: string): Promise<boolean> {
    return this.userRepository.updateIfPending(id, { password: passwordEncrypt, mustChangePassword: false });
  }

  setTemporaryPasswordIfPending(id: number, passwordEncrypt: string): Promise<boolean> {
    return this.userRepository.updateIfPending(id, { password: passwordEncrypt });
  }

  // Dedicated setter (instead of reusing updateUser, which expects name/nickName/email and runs
  // uniqueness checks that don't apply here) — written by core/permissions-administration (Flow 5),
  // optionally inside a transaction shared with UserPermissionOverrideService.replaceForUser.
  async updateRole(id: number, roleId: number | null, queryRunner?: QueryRunner): Promise<void> {
    await this.userRepository.updateById({ id }, { roleId }, queryRunner);
  }

  // Admin user list/detail (Flow 6) — never returns `password`.
  async listUsers(query: ListUsersQueryDto): Promise<PaginatedResponseDto<UserListItemDto>> {
    const [users, total] = await this.userRepository.findPageWithRole(query);
    return { items: users.map((user) => this.toListItem(user)), total, page: query.page, limit: query.limit };
  }

  async findOneOrThrow(id: number): Promise<UserEntity> {
    const user = await this.userRepository.findById({ id });
    if (!user) throw new AppException(CONSTANTS_USER_ERROR.notFound, HttpStatus.NOT_FOUND);
    return user;
  }

  // Admin single-user view — same sanitized shape as listUsers(), never the raw entity
  // (findOneOrThrow() above is for internal existence checks only, it still carries `password`).
  async findOneForAdmin(id: number): Promise<UserListItemDto> {
    const user = await this.userRepository.findByIdWithRole(id);
    if (!user) throw new AppException(CONSTANTS_USER_ERROR.notFound, HttpStatus.NOT_FOUND);
    return this.toListItem(user);
  }

  // Self-service profile (GET /user/me): the account always comes from the token, never from the client.
  async getMyProfile(id: number): Promise<MyProfileDto> {
    const user = await this.userRepository.findByIdWithRole(id);
    if (!user) throw new AppException(CONSTANTS_USER_ERROR.notFound, HttpStatus.NOT_FOUND);
    return { ...this.toListItem(user), roleLabel: user.role?.label ?? null };
  }

  // Points the account at its profile photo (a file), or clears it with null. The caller owns the file's lifecycle.
  async setAvatar(userId: number, fileId: number | null, queryRunner?: QueryRunner): Promise<void> {
    await this.userRepository.updateById({ id: userId }, { avatarFileId: fileId }, queryRunner);
  }

  // Admin editing another account's basic info — role/permission assignment is a separate endpoint
  // (core/permissions-administration), never bundled here.
  async adminUpdate(id: number, adminUpdateUserDto: AdminUpdateUserDto): Promise<boolean> {
    await this.findOneOrThrow(id);
    await this.assertUnique(adminUpdateUserDto, id);
    try {
      await this.userRepository.updateById({ id }, adminUpdateUserDto);
    } catch (error: unknown) {
      this.throwIfUniqueViolation(error);
      throw error;
    }
    return true;
  }

  private toListItem(user: UserEntity): UserListItemDto {
    return {
      id: user.id,
      name: user.name,
      nickName: user.nickName,
      email: user.email,
      isState: user.isState,
      roleKey: user.role?.key ?? null,
      avatarFileId: user.avatarFileId ?? null,
      pendingActivation: user.mustChangePassword,
    };
  }

  lockActiveIdsByRoleKey(roleKey: string, queryRunner: QueryRunner): Promise<number[]> {
    return this.userRepository.lockActiveIdsByRoleKey(roleKey, queryRunner);
  }

  async softDelete(id: number, queryRunner: QueryRunner): Promise<void> {
    await this.userRepository.softDelete({ id }, queryRunner);
  }

  // Login lockout (the module exports only this service, so the lockout is reached through it).
  assertNotLocked(user: Pick<UserEntity, 'lockedUntil'>): void {
    this.loginLockoutService.assertNotLocked(user);
  }

  registerFailedLogin(userId: number): Promise<void> {
    return this.loginLockoutService.registerFailedAttempt(userId);
  }

  resetLoginLock(userId: number): Promise<void> {
    return this.loginLockoutService.resetLockState(userId);
  }

  removeSensitiveData(user: UserEntity) {
    return this.userRepository.deleteSensitiveData(user);
  }
}
