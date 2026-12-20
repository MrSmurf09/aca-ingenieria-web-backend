// libraries
import { HttpStatus, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';

// services
import { ArgonService } from '../../common/service/argon2.service';
import { Base64Service } from '../../common/service/base64.service';
import { EnvironmentService } from '../../common/service/environment.service';
import { TotpService } from '../../common/service/totp.service';
import { UserService } from '../../repositories/user/user.service';
import { UserMfaService } from '../../repositories/user-mfa/user-mfa.service';
import { RefreshTokenService } from '../../repositories/refresh-token/refresh-token.service';

// exceptions
import { AppException } from '../../common/exceptions/app.exception';

// strategies
import { AuthenticatedUser } from '../../common/strategies/jwt.strategy.service';

// interface
import { MfaRecoveryCodesResponse, MfaSetupResponse, MfaStatusResponse } from './mfa.interface';

// constant
import * as CONSTANTS_GLOBAL_ERROR from '../../common/constants/global/error.json';
import * as CONSTANTS_MFA_ERROR from './constants/mfa.errors.json';
import { MFA_ENABLED_ENV } from '../../common/constants/global/mfa.constants';

/**
 * Self-service management of the second factor. Every method takes the authenticated account from the token, never an
 * id from the client. Secrets and codes are only ever returned, never logged.
 */
@Injectable()
export class MfaFlowService implements OnApplicationBootstrap {
  private readonly logger = new Logger(MfaFlowService.name);

  constructor(
    private readonly userService: UserService,
    private readonly userMfaService: UserMfaService,
    private readonly refreshTokenService: RefreshTokenService,
    private readonly argonService: ArgonService,
    private readonly base64Service: Base64Service,
    private readonly totpService: TotpService,
    private readonly environmentService: EnvironmentService
  ) {}

  // Turning the switch off after accounts enrolled silently downgrades them to the password alone: say so at start.
  onApplicationBootstrap(): void {
    if (!this.environmentService.getBoolean(MFA_ENABLED_ENV, false)) {
      this.logger.log(
        `${MFA_ENABLED_ENV} is off: sign in asks for no second factor, even for accounts already enrolled.`
      );
    }
  }

  async status(userId: number): Promise<MfaStatusResponse> {
    return {
      enabled: await this.userMfaService.isEnrolled(userId),
      recoveryCodesRemaining: await this.userMfaService.remainingRecoveryCodes(userId),
    };
  }

  // A token alone cannot start or replace an enrollment: the password is checked first, so a wrong one never reveals
  // whether the account is already enrolled and nothing is generated or stored.
  async setup(user: AuthenticatedUser, credentialAuth: string | undefined): Promise<MfaSetupResponse> {
    if (!(await this.isPasswordRight(user, credentialAuth))) {
      await this.userService.registerFailedLogin(user.id);
      throw new AppException(CONSTANTS_MFA_ERROR.invalidCode, HttpStatus.BAD_REQUEST);
    }
    await this.assertNotEnrolled(user.id);
    const secret = await this.userMfaService.startSetup(user.id);
    return { secret, otpauthUri: this.totpService.buildUri(secret, user.email) };
  }

  async confirm(userId: number, code: string): Promise<MfaRecoveryCodesResponse> {
    await this.assertNotEnrolled(userId);
    if (!(await this.userMfaService.hasPendingSetup(userId))) {
      throw new AppException(CONSTANTS_MFA_ERROR.noSetupInProgress, HttpStatus.CONFLICT);
    }
    const recoveryCodes = await this.userMfaService.confirmSetup(userId, code);
    if (!recoveryCodes) throw new AppException(CONSTANTS_MFA_ERROR.invalidCode, HttpStatus.BAD_REQUEST);
    return { recoveryCodes };
  }

  async disable(user: AuthenticatedUser, credentialAuth: string | undefined, code: string): Promise<boolean> {
    await this.assertPasswordAndCode(user, credentialAuth, code);
    await this.userMfaService.disable(user.id);
    // A thief holding a refresh token loses it with the second factor that was protecting the account.
    await this.refreshTokenService.revokeAllForUser(user.id);
    return true;
  }

  async regenerateRecoveryCodes(
    user: AuthenticatedUser,
    credentialAuth: string | undefined,
    code: string
  ): Promise<MfaRecoveryCodesResponse> {
    await this.assertPasswordAndCode(user, credentialAuth, code);
    return { recoveryCodes: await this.userMfaService.regenerateRecoveryCodes(user.id) };
  }

  private async assertNotEnrolled(userId: number): Promise<void> {
    if (await this.userMfaService.isEnrolled(userId)) {
      throw new AppException(CONSTANTS_MFA_ERROR.alreadyEnabled, HttpStatus.CONFLICT);
    }
  }

  // Sensitive changes need both the password and a code. A wrong one counts toward the same lockout as a wrong login and
  // the answer never says which of the two failed.
  private async assertPasswordAndCode(
    user: AuthenticatedUser,
    credentialAuth: string | undefined,
    code: string
  ): Promise<void> {
    const passwordOk = await this.isPasswordRight(user, credentialAuth);
    // The code is inspected even after a wrong password, so the work done does not tell which one failed, but it is only
    // spent when the password is right too: a thief guessing passwords cannot burn the owner's TOTP step or recovery codes.
    const found = await this.userMfaService.inspectSecondFactor(user.id, code);
    if (!passwordOk || !found || !(await this.userMfaService.spendSecondFactor(user.id, found))) {
      await this.userService.registerFailedLogin(user.id);
      throw new AppException(CONSTANTS_MFA_ERROR.invalidCode, HttpStatus.BAD_REQUEST);
    }
  }

  // Missing header: 400. Locked account: refused before the compare. The caller counts a wrong password as a failed login.
  private async isPasswordRight(user: AuthenticatedUser, credentialAuth: string | undefined): Promise<boolean> {
    if (!credentialAuth) throw new AppException(CONSTANTS_GLOBAL_ERROR.credentialAuth, HttpStatus.BAD_REQUEST);
    this.userService.assertNotLocked(user);
    return this.argonService.comparePasswords(this.base64Service.decodeBase64(credentialAuth), user.password);
  }
}
