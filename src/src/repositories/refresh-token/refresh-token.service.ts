// libraries
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { createHash, randomBytes, randomUUID } from 'crypto';

// services
import { EnvironmentService } from '../../common/service/environment.service';

// exceptions
import { AppException } from '../../common/exceptions/app.exception';

// repositories
import { RefreshTokenRepository } from './repositories/refresh-token.repository';

// constant
import { DAY_IN_MS, REFRESH_TOKEN_RETENTION_DAYS } from '../../common/constants/global/cleanup.constants';
import * as CONSTANTS_REFRESH_TOKEN_ERROR from './constants/refresh-token.errors.json';

const DEFAULT_TTL_SECONDS = 7 * 24 * 60 * 60;
const MAX_TTL_SECONDS = 90 * 24 * 60 * 60;

export interface IssuedRefreshToken {
  userId: number;
  refreshToken: string;
}

/**
 * Opaque refresh tokens with rotation: each token is used once and answered with a new one of the same family.
 * Presenting a token that was already used means it leaked (or was replayed), so the whole family is revoked.
 * The lifetime is absolute: it starts at login and rotations inherit the same expiry, so a session always ends.
 */
@Injectable()
export class RefreshTokenService {
  private readonly logger = new Logger(RefreshTokenService.name);

  constructor(
    private readonly refreshTokenRepository: RefreshTokenRepository,
    private readonly environmentService: EnvironmentService
  ) {}

  // A new login starts a family with a fresh expiry; a rotation passes the family's expiry along.
  async issue(
    userId: number,
    familyId: string = randomUUID(),
    expiresAt: Date = this.newFamilyExpiry()
  ): Promise<{ id: number; refreshToken: string }> {
    const refreshToken = randomBytes(32).toString('base64url');
    const created = await this.refreshTokenRepository.create({
      userId,
      familyId,
      tokenHash: this.hash(refreshToken),
      expiresAt,
    });
    return { id: created.id, refreshToken };
  }

  async rotate(refreshToken: string): Promise<IssuedRefreshToken> {
    const current = await this.refreshTokenRepository
      .find()
      .where({ tokenHash: this.hash(refreshToken) })
      .getOne();
    if (!current) throw this.invalid();

    if (current.revokedAt) {
      this.logger.warn(`Refresh token reuse detected for user ${current.userId}; revoking family ${current.familyId}`);
      await this.refreshTokenRepository.revokeFamily(current.familyId);
      throw this.invalid();
    }
    if (current.expiresAt.getTime() <= Date.now()) throw this.invalid();

    const next = await this.issue(current.userId, current.familyId, current.expiresAt);
    // Lost a race with a concurrent use of the same token: treat it as reuse.
    if (!(await this.refreshTokenRepository.revokeIfActive(current.id, next.id))) {
      await this.refreshTokenRepository.revokeFamily(current.familyId);
      throw this.invalid();
    }
    return { userId: current.userId, refreshToken: next.refreshToken };
  }

  // Logout: only revokes the family if the token belongs to the authenticated user.
  async revoke(refreshToken: string, userId: number): Promise<void> {
    const current = await this.refreshTokenRepository
      .find()
      .where({ tokenHash: this.hash(refreshToken) })
      .getOne();
    if (current?.userId === userId) await this.refreshTokenRepository.revokeFamily(current.familyId);
  }

  revokeAllForUser(userId: number): Promise<void> {
    return this.refreshTokenRepository.revokeAllForUser(userId);
  }

  private newFamilyExpiry(): Date {
    const ttl = this.environmentService.getInt('REFRESH_TOKEN_TTL_SECONDS', DEFAULT_TTL_SECONDS, 1, MAX_TTL_SECONDS);
    return new Date(Date.now() + ttl * 1000);
  }

  private hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  // One generic error for every failure: the client cannot tell expired from unknown from reused.
  private invalid(): AppException {
    return new AppException(CONSTANTS_REFRESH_TOKEN_ERROR.invalidRefreshToken, HttpStatus.UNAUTHORIZED);
  }

  // Nightly cleanup (core/cleanup): deletes the tokens expired or revoked more than the retention window ago.
  async purgeExpired(): Promise<number> {
    return await this.refreshTokenRepository.purgeOlderThan(
      new Date(Date.now() - REFRESH_TOKEN_RETENTION_DAYS * DAY_IN_MS)
    );
  }
}
