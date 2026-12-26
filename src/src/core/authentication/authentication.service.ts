// libraries
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { randomInt } from 'crypto';

// services
import { Base64Service } from '../../common/service/base64.service';
import { ArgonService } from '../../common/service/argon2.service';
import { JsonWebTokenService } from '../../common/service/json-web-token.service';
import { EnvironmentService } from '../../common/service/environment.service';
import { EmailQueueService } from '../../common/queue/email-queue.service';
import { UserService } from '../../repositories/user/user.service';
import { CodeSmsService } from '../../repositories/code-sms/code-sms.service';
import { RefreshTokenService } from '../../repositories/refresh-token/refresh-token.service';
import { UserMfaService } from '../../repositories/user-mfa/user-mfa.service';
import { MfaChallengeService } from '../mfa/mfa-challenge.service';
import { RecoveryTicketService } from './recovery-ticket.service';

// interface
import { MfaFirstFactor, MfaRequiredResponse } from '../mfa/mfa.interface';

// exceptions
import { AppException } from '../../common/exceptions/app.exception';

// context
import { setRequestUser } from '../../common/context/request-context';

// strategies
import { AuthenticatedUser } from '../../common/strategies/jwt.strategy.service';

// constant
import * as codeError from './constants/error-message.json';
import * as CONSTANTS_REFRESH_TOKEN_ERROR from '../../repositories/refresh-token/constants/refresh-token.errors.json';
import { AuthMethod, RECOVERY_MAX_AGE_SECONDS } from '../../common/constants/services/auth-token.constants';
import * as CONSTANTS_NODEMAILER from '../../common/constants/services/nodemailer.json';
import * as CONSTANTS_CODE_SMS from '../../repositories/code-sms/constants/code-sms.constants.json';
import * as CONSTANTS_GLOBAL_ERROR from '../../common/constants/global/error.json';
import * as CONSTANTS_MFA_ERROR from '../mfa/constants/mfa.errors.json';
import { MFA_ENABLED_ENV } from '../../common/constants/global/mfa.constants';

type SessionUser = NonNullable<Awaited<ReturnType<UserService['findById']>>>;

@Injectable()
export class AuthenticationService {
  private readonly logger = new Logger(AuthenticationService.name);

  constructor(
    private readonly userService: UserService,
    private readonly codeSmsService: CodeSmsService,
    private readonly base64Service: Base64Service,
    private readonly argonService: ArgonService,
    private readonly jsonWebTokenService: JsonWebTokenService,
    private readonly emailQueueService: EmailQueueService,
    private readonly refreshTokenService: RefreshTokenService,
    private readonly mfaChallengeService: MfaChallengeService,
    private readonly userMfaService: UserMfaService,
    private readonly environmentService: EnvironmentService,
    private readonly recoveryTicketService: RecoveryTicketService
  ) {}

  getRandomCode(): string {
    try {
      // CSPRNG: Math.random is predictable and must not generate secrets.
      const randomNumber = randomInt(0, 1000000);
      const formattedNumber = randomNumber.toString().padStart(6, '0');
      return formattedNumber;
    } catch (error) {
      throw new AppException(codeError.getRandomCode, HttpStatus.BAD_REQUEST, { cause: error });
    }
  }

  validateEmail(email: string): { credential: string } {
    // The answer does not depend on the account: the ticket is random, nothing is looked up before answering, and the
    // lookup, the code and the email run afterwards. An unknown email and a real one take the same time to answer.
    const credential = this.recoveryTicketService.newTicket();
    void this.startRecovery(email, credential).catch((error: unknown) => {
      this.logger.error(
        `Could not start a password recovery: ${error instanceof Error ? error.message : String(error)}`
      );
    });
    return { credential };
  }

  // An unknown email and a disabled account get no code and no stored ticket: the ticket they hold points to nothing.
  private async startRecovery(email: string, ticket: string): Promise<void> {
    const user = await this.userService.findByEmail(email);
    if (!user?.isState) return;
    const code = this.getRandomCode();
    await this.codeSmsService.createCode(user.id, code);
    // The ticket exists before the email can be read, so the first code exchange never races it.
    await this.recoveryTicketService.store(ticket, user.id);
    await this.emailQueueService.enqueue(
      CONSTANTS_NODEMAILER.templateSendCode,
      user.email,
      { code, name: user.name, minutes: CONSTANTS_CODE_SMS.CODE_TTL_MINUTES },
      CONSTANTS_CODE_SMS.CODE_TTL_MINUTES
    );
  }

  async verifyCode(credentialIdentifier: string | undefined, code: string) {
    if (!credentialIdentifier)
      throw new AppException(CONSTANTS_GLOBAL_ERROR.credentialIdentifier, HttpStatus.BAD_REQUEST);
    // A ticket that is unknown, expired, used up or points to nothing answers like a wrong code, and so does an account
    // that spent its budget of wrong codes.
    const userId = await this.recoveryTicketService.startAttempt(credentialIdentifier);
    if (userId === null) return false;
    const user = await this.userService.findById(userId);
    if (!user || !(await this.codeSmsService.verifyCode(user.id, code))) {
      await this.recoveryTicketService.registerFailure(credentialIdentifier, userId);
      return false;
    }
    // The ticket works once: of two simultaneous right codes only one gets a session.
    if (!(await this.recoveryTicketService.consume(credentialIdentifier))) return false;
    await this.recoveryTicketService.clearFailures(user.id);
    await this.codeSmsService.deleteCodes(user.id);
    // A code issued before the account was disabled must not open a session: false, like a wrong code.
    if (!user.isState) return false;
    // The emailed code alone must not skip the second factor: it goes through the same gate as the password.
    return this.secondFactorOrSession(user, 'otp');
  }

  async login(email: string, credentialAuth: string | undefined) {
    if (!credentialAuth) throw new AppException(CONSTANTS_GLOBAL_ERROR.credentialAuth, HttpStatus.BAD_REQUEST);
    const password = this.base64Service.decodeBase64(credentialAuth);
    const user = await this.userService.findByEmail(email);
    if (!user) {
      // Same work as for a real account, so the response time does not reveal whether the email exists.
      await this.argonService.verifyDummy(password);
      return false;
    }

    this.userService.assertNotLocked(user);
    if (!(await this.argonService.comparePasswords(password, user.password))) {
      await this.userService.registerFailedLogin(user.id);
      return false;
    }

    // Right password but disabled account: false, like a wrong password, so the answer does not reveal the state.
    if (!user.isState) return false;

    await this.upgradeHashIfNeeded(user.id, user.password, password);
    // With the second factor pending the lockout counter is not reset yet: only the whole login clears it.
    const gate = await this.challengeIfEnrolled(user.id, 'pwd');
    if (gate) return gate;
    await this.userService.resetLoginLock(user.id);
    return this.buildSession(user, 'pwd');
  }

  // Second step of a login with two-step verification. A wrong code answers false and counts toward the same lockout as
  // a wrong password; an unknown, expired or used-up challenge is a 401. The challenge works once.
  async verifyMfa(challengeToken: string, code: string) {
    const challenge = this.isMfaEnabled() ? await this.mfaChallengeService.find(challengeToken) : null;
    if (!challenge) throw new AppException(CONSTANTS_MFA_ERROR.challengeInvalid, HttpStatus.UNAUTHORIZED);
    // The account comes from the challenge stored in Redis (never from the body): the audit row and the request logs carry it.
    setRequestUser(challenge.userId);
    // The attempt is reserved atomically before the code is looked at: parallel requests cannot test more than the limit.
    if (!(await this.mfaChallengeService.reserveAttempt(challengeToken))) {
      throw new AppException(CONSTANTS_MFA_ERROR.challengeInvalid, HttpStatus.UNAUTHORIZED);
    }
    // Read after the reservation, so the lockout seen here is not older than the attempt.
    const user = await this.userService.findById(challenge.userId);
    if (!user?.isState) throw new AppException(CONSTANTS_MFA_ERROR.challengeInvalid, HttpStatus.UNAUTHORIZED);

    this.userService.assertNotLocked(user);
    if (!(await this.userMfaService.verifySecondFactor(user.id, code))) {
      await this.userService.registerFailedLogin(user.id);
      await this.mfaChallengeService.registerFailure(challengeToken);
      return false;
    }
    // A lock set by a parallel request while the code was checked still wins over a right code.
    const fresh = await this.userService.findById(user.id);
    if (!fresh?.isState) throw new AppException(CONSTANTS_MFA_ERROR.challengeInvalid, HttpStatus.UNAUTHORIZED);
    this.userService.assertNotLocked(fresh);
    if (!(await this.mfaChallengeService.consume(challengeToken))) {
      throw new AppException(CONSTANTS_MFA_ERROR.challengeInvalid, HttpStatus.UNAUTHORIZED);
    }

    await this.userService.resetLoginLock(user.id);
    return this.buildSession(fresh, challenge.method);
  }

  // The account comes from the access token, never from a header the client controls.
  async changePassword(
    authUser: AuthenticatedUser,
    credentialAuth: string | undefined,
    credentialBeforeAuth: string | undefined
  ) {
    if (!credentialAuth || !credentialBeforeAuth)
      throw new AppException(CONSTANTS_GLOBAL_ERROR.credentialAuth, HttpStatus.BAD_REQUEST);
    const passwordBefore = this.base64Service.decodeBase64(credentialBeforeAuth);
    const password = this.base64Service.decodeBase64(credentialAuth);

    this.userService.assertNotLocked(authUser);
    if (!(await this.argonService.comparePasswords(passwordBefore, authUser.password))) {
      await this.userService.registerFailedLogin(authUser.id);
      return false;
    }
    await this.setPassword(authUser.id, password);
    return true;
  }

  // Resetting a password without knowing the old one needs proof of the mailbox: a verification code used moments ago.
  async recoverPassword(authUser: AuthenticatedUser, credentialAuth: string | undefined) {
    if (!credentialAuth) throw new AppException(CONSTANTS_GLOBAL_ERROR.credentialAuth, HttpStatus.BAD_REQUEST);
    const issuedAt = authUser.auth.issuedAt ?? 0;
    const isRecent = Date.now() / 1000 - issuedAt <= RECOVERY_MAX_AGE_SECONDS;
    if (authUser.auth.method !== 'otp' || !isRecent)
      throw new AppException(codeError.recoveryRequired, HttpStatus.UNAUTHORIZED);

    await this.setPassword(authUser.id, this.base64Service.decodeBase64(credentialAuth));
    return true;
  }

  async refresh(refreshToken: string) {
    const rotated = await this.refreshTokenService.rotate(refreshToken);
    const user = await this.userService.findById(rotated.userId);
    if (!user?.isState) {
      await this.refreshTokenService.revokeAllForUser(rotated.userId);
      throw new AppException(CONSTANTS_REFRESH_TOKEN_ERROR.invalidRefreshToken, HttpStatus.UNAUTHORIZED);
    }
    return {
      token: this.jsonWebTokenService.getJwtToken({ id: user.id }, 'refresh'),
      refreshToken: rotated.refreshToken,
    };
  }

  async logout(authUser: AuthenticatedUser, refreshToken: string) {
    await this.refreshTokenService.revoke(refreshToken, authUser.id);
    return true;
  }

  // Reaching this method already means the AuthGuard('jwt') accepted the access token (signature,
  // expiration, isState all checked by JwtStrategyService.validate) — nothing left to verify here.
  validateSession(): { status: true } {
    return { status: true };
  }

  // Changing the password ends every session: a thief holding a refresh token loses access.
  private async setPassword(userId: number, password: string): Promise<void> {
    await this.userService.setChosenPassword(userId, await this.argonService.hashPassword(password));
    await this.refreshTokenService.revokeAllForUser(userId);
  }

  // Hashes made with weaker parameters are upgraded transparently at the next successful login.
  private async upgradeHashIfNeeded(userId: number, storedHash: string, password: string): Promise<void> {
    if (!this.argonService.needsRehash(storedHash)) return;
    await this.userService.updatePassword(userId, await this.argonService.hashPassword(password));
  }

  private isMfaEnabled(): boolean {
    return this.environmentService.getBoolean(MFA_ENABLED_ENV, false);
  }

  // The single gate every first factor goes through: a challenge when the feature is on and the account is enrolled.
  private async challengeIfEnrolled(userId: number, method: MfaFirstFactor): Promise<MfaRequiredResponse | null> {
    if (!this.isMfaEnabled() || !(await this.userMfaService.isEnrolled(userId))) return null;
    return { mfaRequired: true, ...(await this.mfaChallengeService.issue(userId, method)) };
  }

  private async secondFactorOrSession(user: SessionUser, method: MfaFirstFactor) {
    const gate = await this.challengeIfEnrolled(user.id, method);
    if (gate) return gate;
    return this.buildSession(user, method);
  }

  private async buildSession(user: SessionUser, method: AuthMethod) {
    const userValidate = this.userService.removeSensitiveData(user);
    const token = this.jsonWebTokenService.getJwtToken({ id: user.id }, method);
    const { refreshToken } = await this.refreshTokenService.issue(user.id);
    return { user: userValidate, token, refreshToken, mustChangePassword: user.mustChangePassword };
  }
}
