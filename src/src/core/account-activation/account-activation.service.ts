// libraries
import { HttpStatus, Injectable } from '@nestjs/common';

// services
import { ActivationTokenService } from './activation-token.service';
import { UserService } from '../../repositories/user/user.service';
import { RefreshTokenService } from '../../repositories/refresh-token/refresh-token.service';
import { ArgonService } from '../../common/service/argon2.service';
import { Base64Service } from '../../common/service/base64.service';
import { EnvironmentService } from '../../common/service/environment.service';
import { EmailQueueService } from '../../common/queue/email-queue.service';

// utils and exceptions
import { AppException } from '../../common/exceptions/app.exception';
import { generateTemporaryPassword } from '../../common/utils/temporary-password';

// constants
import {
  ACTIVATION_PASSWORD_MAX_LENGTH,
  ACTIVATION_PASSWORD_MIN_LENGTH,
  ACTIVATION_TTL_HOURS,
  APP_PUBLIC_URL_ENV,
  APP_PUBLIC_URL_FALLBACK,
} from '../../common/constants/global/activation.constants';
import * as CONSTANTS_ACTIVATION_ERROR from './constants/account-activation.errors.json';
import * as CONSTANTS_NODEMAILER from '../../common/constants/services/nodemailer.json';
import * as CONSTANTS_GLOBAL_ERROR from '../../common/constants/global/error.json';

// dto
import { ActivatedAccountResponseDto } from './dto/account-activation.dto';

// entity
import { UserEntity } from '../../repositories/user/entities/user.entity';

@Injectable()
export class AccountActivationService {
  constructor(
    private readonly activationTokenService: ActivationTokenService,
    private readonly userService: UserService,
    private readonly refreshTokenService: RefreshTokenService,
    private readonly argonService: ArgonService,
    private readonly base64Service: Base64Service,
    private readonly environmentService: EnvironmentService,
    private readonly emailQueueService: EmailQueueService
  ) {}

  // Sends the welcome email with a fresh link. A Redis outage here never fails the caller: the administrator can resend.
  async invite(user: Pick<UserEntity, 'id' | 'email'>): Promise<void> {
    let token: string;
    try {
      token = await this.activationTokenService.issue(user.id, user.email);
    } catch {
      return;
    }
    await this.emailQueueService.enqueue(
      CONSTANTS_NODEMAILER.templateWelcome,
      user.email,
      { activationUrl: this.linkFor(token), hours: ACTIVATION_TTL_HOURS },
      ACTIVATION_TTL_HOURS * 60
    );
  }

  // Backup 1: a new link for an account that has not been activated yet; the previous link stops working.
  async resend(userId: number): Promise<boolean> {
    const user = await this.findPendingOrThrow(userId);
    const token = await this.activationTokenService.issue(user.id, user.email);
    await this.emailQueueService.enqueue(
      CONSTANTS_NODEMAILER.templateWelcome,
      user.email,
      { activationUrl: this.linkFor(token), hours: ACTIVATION_TTL_HOURS },
      ACTIVATION_TTL_HOURS * 60
    );
    return true;
  }

  // Backup 2: a temporary password for an account that has not been activated yet. It replaces the link and ends any
  // session. Only pending accounts: the people who create users cannot use this to take over an active account.
  async generateTemporaryPassword(userId: number): Promise<string> {
    const user = await this.findPendingOrThrow(userId);
    const temporaryPassword = generateTemporaryPassword();
    // The hash first, then one conditional write: if the person activated in between, nothing changes and it is a 409.
    const hash = await this.argonService.hashPassword(temporaryPassword);
    if (!(await this.userService.setTemporaryPasswordIfPending(user.id, hash))) {
      throw new AppException(CONSTANTS_ACTIVATION_ERROR.alreadyActive, HttpStatus.CONFLICT);
    }
    await this.activationTokenService.revokeFor(user.id);
    await this.refreshTokenService.revokeAllForUser(user.id);
    return temporaryPassword;
  }

  // The person picks a password with the link. Whatever is wrong with the token, the answer is the same.
  // Answers the account's email: whoever holds the single-use token owns that mailbox, and the page uses it to sign the
  // person in with the password just chosen (through the normal login, with its lockout and second factor).
  async activate(token: string, credentialAuth: string | undefined): Promise<ActivatedAccountResponseDto> {
    if (!credentialAuth) throw new AppException(CONSTANTS_GLOBAL_ERROR.credentialAuth, HttpStatus.BAD_REQUEST);
    const password = this.base64Service.decodeBase64(credentialAuth);
    if (password.length < ACTIVATION_PASSWORD_MIN_LENGTH || password.length > ACTIVATION_PASSWORD_MAX_LENGTH) {
      throw new AppException(CONSTANTS_ACTIVATION_ERROR.weakPassword, HttpStatus.BAD_REQUEST);
    }
    const redeemed = await this.activationTokenService.redeem(token);
    const user = redeemed === null ? null : await this.userService.findById(redeemed.userId);
    // The link only works for the address it was sent to, and the write only lands while the account is still pending.
    if (
      !redeemed ||
      !user ||
      !user.isState ||
      this.activationTokenService.emailHashOf(user.email) !== redeemed.emailHash ||
      !(await this.userService.setChosenPasswordIfPending(user.id, await this.argonService.hashPassword(password)))
    ) {
      throw new AppException(CONSTANTS_ACTIVATION_ERROR.invalidLink, HttpStatus.BAD_REQUEST);
    }
    await this.refreshTokenService.revokeAllForUser(user.id);
    return { email: user.email };
  }

  private async findPendingOrThrow(userId: number): Promise<UserEntity> {
    const user = await this.userService.findOneOrThrow(userId);
    if (!user.mustChangePassword) {
      throw new AppException(CONSTANTS_ACTIVATION_ERROR.alreadyActive, HttpStatus.CONFLICT);
    }
    return user;
  }

  private linkFor(token: string): string {
    const base = (this.environmentService.get(APP_PUBLIC_URL_ENV) || APP_PUBLIC_URL_FALLBACK).replace(/\/+$/, '');
    return `${base}/activate?token=${token}`;
  }
}
