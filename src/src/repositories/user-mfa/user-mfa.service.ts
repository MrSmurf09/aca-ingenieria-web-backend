// libraries
import { Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { DataSource, QueryRunner } from 'typeorm';

// services
import { ArgonService } from '../../common/service/argon2.service';
import { SecretCipherService } from '../../common/service/secret-cipher.service';
import { TotpService } from '../../common/service/totp.service';

// repositories
import { UserMfaRepository } from './repositories/user-mfa.repository';
import { MfaRecoveryCodeRepository } from './repositories/mfa-recovery-code.repository';

// constant
import {
  MFA_RECOVERY_LOOKUP_LABEL,
  RECOVERY_CODE_ALPHABET,
  RECOVERY_CODE_CHARACTERS,
  RECOVERY_CODE_COUNT,
  TOTP_DIGITS,
} from '../../common/constants/global/mfa.constants';

// What a right code resolved to, not yet consumed.
export type SecondFactorMatch = { kind: 'totp'; step: number } | { kind: 'recovery'; id: number };

const TOTP_SHAPE = new RegExp(`^\\d{${TOTP_DIGITS}}$`);
const RECOVERY_GROUP = RECOVERY_CODE_CHARACTERS / 2;

/**
 * The second factor of an account: the TOTP secret (encrypted at rest) and its recovery codes (Argon2 hashes). It only
 * answers true / false / the new values; the flow above it (core/mfa) decides the HTTP errors. Secrets and codes are
 * never logged here.
 */
@Injectable()
export class UserMfaService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly userMfaRepository: UserMfaRepository,
    private readonly mfaRecoveryCodeRepository: MfaRecoveryCodeRepository,
    private readonly secretCipherService: SecretCipherService,
    private readonly totpService: TotpService,
    private readonly argonService: ArgonService
  ) {}

  // True only for a confirmed enrollment: a setup in progress does not gate the login.
  isEnrolled(userId: number): Promise<boolean> {
    return this.userMfaRepository.isConfirmed(userId);
  }

  hasPendingSetup(userId: number): Promise<boolean> {
    return this.userMfaRepository.hasPending(userId);
  }

  // Starts (or restarts) an enrollment and returns the new Base32 secret, which the caller shows once. The caller
  // refuses the call when the account is already enrolled.
  async startSetup(userId: number): Promise<string> {
    const secret = this.totpService.generateSecret();
    await this.userMfaRepository.deletePending(userId);
    await this.userMfaRepository.create({
      userId,
      secretEncrypted: this.secretCipherService.encrypt(secret, String(userId)),
    });
    return secret;
  }

  // Activates the pending setup when the code is right and returns the first set of recovery codes; null when there is
  // no setup in progress or the code is wrong (the setup stays pending). The code's step is consumed.
  async confirmSetup(userId: number, code: string): Promise<string[] | null> {
    const pending = await this.userMfaRepository.find().where({ userId }).andWhere('"confirmedAt" IS NULL').getOne();
    if (!pending) return null;
    const step = this.totpService.verify(
      this.secretCipherService.decrypt(pending.secretEncrypted, String(userId)),
      code
    );
    if (step === null) return null;

    const codes = this.generateRecoveryCodes();
    const hashes = await this.hashAll(codes);
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    try {
      if (!(await this.userMfaRepository.confirm(userId, step, queryRunner))) {
        await queryRunner.rollbackTransaction();
        return null;
      }
      await this.storeRecoveryCodes(userId, hashes, queryRunner);
      await queryRunner.commitTransaction();
      return codes;
    } catch (error: unknown) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  // The second factor of a login: a TOTP code (6 digits) or a recovery code (10 characters). A TOTP step is accepted once;
  // a recovery code is spent. Anything else is false, never which part failed.
  async verifySecondFactor(userId: number, code: string): Promise<boolean> {
    const found = await this.inspectSecondFactor(userId, code);
    return found !== null && (await this.spendSecondFactor(userId, found));
  }

  // Looks at the code without consuming it: the same work as verifySecondFactor, no state change. A sensitive action
  // inspects first and spends only once everything else (the password) is right.
  async inspectSecondFactor(userId: number, code: string): Promise<SecondFactorMatch | null> {
    const mfa = await this.userMfaRepository.find().where({ userId }).andWhere('"confirmedAt" IS NOT NULL').getOne();
    if (!mfa) return null;
    if (TOTP_SHAPE.test(code)) {
      const step = this.totpService.verify(this.secretCipherService.decrypt(mfa.secretEncrypted, String(userId)), code);
      return step === null ? null : { kind: 'totp', step };
    }
    const id = await this.findRecoveryCode(userId, code);
    return id === null ? null : { kind: 'recovery', id };
  }

  // Consumes what inspectSecondFactor found. Atomic: of two requests with the same code only one gets `true`.
  spendSecondFactor(userId: number, found: SecondFactorMatch): Promise<boolean> {
    return found.kind === 'totp'
      ? this.userMfaRepository.acceptStep(userId, found.step)
      : this.mfaRecoveryCodeRepository.markUsed(found.id);
  }

  // A new set replaces the old one: the previous codes stop working.
  async regenerateRecoveryCodes(userId: number): Promise<string[]> {
    const codes = this.generateRecoveryCodes();
    const hashes = await this.hashAll(codes);
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    try {
      await this.storeRecoveryCodes(userId, hashes, queryRunner);
      await queryRunner.commitTransaction();
      return codes;
    } catch (error: unknown) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  remainingRecoveryCodes(userId: number): Promise<number> {
    return this.mfaRecoveryCodeRepository.countUnused(userId);
  }

  // Hard delete: the secret and the codes are rebuilt on the next enrollment, nobody needs them back.
  async disable(userId: number): Promise<void> {
    await this.mfaRecoveryCodeRepository.delete({ userId });
    await this.userMfaRepository.delete({ userId });
  }

  // The id of the unused row this code opens, or null. The keyed lookup finds the one candidate row, so an unknown code
  // costs no Argon2 work and a known one exactly one.
  private async findRecoveryCode(userId: number, input: string): Promise<number | null> {
    const normalized = input.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (normalized.length !== RECOVERY_CODE_CHARACTERS) return null;

    const row = await this.mfaRecoveryCodeRepository.findUnusedByLookup(userId, this.lookupHash(normalized));
    if (!row || !(await this.argonService.comparePasswords(normalized, row.codeHash))) return null;
    return row.id;
  }

  // 10 characters from a 32-letter alphabet (50 bits) as XXXXX-XXXXX. 256 is a multiple of 32, so `& 31` is unbiased.
  private generateRecoveryCodes(): string[] {
    return Array.from({ length: RECOVERY_CODE_COUNT }, () => {
      const characters = Array.from(randomBytes(RECOVERY_CODE_CHARACTERS), (byte) => RECOVERY_CODE_ALPHABET[byte & 31]);
      return `${characters.slice(0, RECOVERY_GROUP).join('')}-${characters.slice(RECOVERY_GROUP).join('')}`;
    });
  }

  // Both values are of the normalized code (no dash, upper case), so the user can type it as they like.
  private hashAll(codes: string[]): Promise<{ codeHash: string; lookupHash: string }[]> {
    return Promise.all(
      codes.map(async (code) => {
        const normalized = code.replace('-', '');
        return { codeHash: await this.argonService.hashPassword(normalized), lookupHash: this.lookupHash(normalized) };
      })
    );
  }

  private lookupHash(normalizedCode: string): string {
    return this.secretCipherService.keyedHash(MFA_RECOVERY_LOOKUP_LABEL, normalizedCode);
  }

  private async storeRecoveryCodes(
    userId: number,
    hashes: { codeHash: string; lookupHash: string }[],
    queryRunner: QueryRunner
  ): Promise<void> {
    await this.mfaRecoveryCodeRepository.delete({ userId }, queryRunner);
    await this.mfaRecoveryCodeRepository.createList(
      hashes.map((hash) => ({ userId, ...hash })),
      queryRunner
    );
  }
}
