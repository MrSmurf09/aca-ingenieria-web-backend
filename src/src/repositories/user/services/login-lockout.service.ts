// libraries
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';

// exceptions
import { AppException } from '../../../common/exceptions/app.exception';

// repositories
import { UserRepository } from '../repositories/user.repository';

// entities
import { UserEntity } from '../entities/user.entity';

// constant
import * as CONSTANTS_LOGIN_LOCKOUT from '../constants/login-lockout.constants.json';
import * as CONSTANTS_GLOBAL_ERROR from '../../../common/constants/global/error.json';
import * as CONSTANTS_USER_ERROR from '../constants/user.errors.json';

/**
 * Temporary lockout after repeated failed logins, with progressive backoff:
 * after `MAX_FAILED_ATTEMPTS` failures the account is locked for `LOCK_INTERVAL_MINUTES` and every new lockout
 * doubles that time, up to `LOCK_MAX_MULTIPLIER` times. A successful login clears everything.
 *
 * `assertNotLocked` is read-only and runs before the password is compared. `registerFailedAttempt` runs in a
 * transaction with a pessimistic lock on the user row, so concurrent attempts cannot exceed the limit.
 */
@Injectable()
export class LoginLockoutService {
  private readonly logger = new Logger(LoginLockoutService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly userRepository: UserRepository
  ) {}

  assertNotLocked(user: Pick<UserEntity, 'lockedUntil'>): void {
    if (!user.lockedUntil) return;

    const lockedUntil = new Date(user.lockedUntil);
    if (lockedUntil.getTime() <= Date.now()) return;

    const retryAfterSeconds = Math.max(1, Math.ceil((lockedUntil.getTime() - Date.now()) / 1000));
    throw new AppException(CONSTANTS_GLOBAL_ERROR.tooManyAttempts, HttpStatus.TOO_MANY_REQUESTS, { retryAfterSeconds });
  }

  async registerFailedAttempt(userId: number): Promise<void> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const user = await queryRunner.manager
        .createQueryBuilder(UserEntity, 'user')
        .setLock('pessimistic_write')
        .where('user.id = :userId', { userId })
        .getOne();

      const now = Date.now();
      // Already locked (another request got there first): do not keep counting.
      if (!user || (user.lockedUntil && new Date(user.lockedUntil).getTime() > now)) {
        await queryRunner.commitTransaction();
        return;
      }

      const attempts = user.failedLoginAttempts + 1;
      if (attempts >= CONSTANTS_LOGIN_LOCKOUT.MAX_FAILED_ATTEMPTS) {
        const lockoutCount = user.lockoutCount + 1;
        const multiplier = Math.min(2 ** (lockoutCount - 1), CONSTANTS_LOGIN_LOCKOUT.LOCK_MAX_MULTIPLIER);
        const lockedUntil = new Date(now + CONSTANTS_LOGIN_LOCKOUT.LOCK_INTERVAL_MINUTES * multiplier * 60 * 1000);
        await queryRunner.manager
          .getRepository(UserEntity)
          .update(userId, { failedLoginAttempts: 0, lockoutCount, lockedUntil });
      } else {
        await queryRunner.manager.getRepository(UserEntity).update(userId, { failedLoginAttempts: attempts });
      }

      await queryRunner.commitTransaction();
    } catch (error: unknown) {
      await queryRunner.rollbackTransaction();
      this.logger.error(error);
      throw new AppException(CONSTANTS_USER_ERROR.lockoutUpdateFailed, HttpStatus.INTERNAL_SERVER_ERROR);
    } finally {
      await queryRunner.release();
    }
  }

  async resetLockState(userId: number): Promise<void> {
    await this.userRepository.updateById(
      { id: userId },
      { failedLoginAttempts: 0, lockoutCount: 0, lockedUntil: null }
    );
  }
}
