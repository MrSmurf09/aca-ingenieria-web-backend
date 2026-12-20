// libraries
import { Injectable } from '@nestjs/common';
import { timingSafeEqual } from 'crypto';

// repositories
import { CodeSmsRepository } from './repositories/code-sms.repository';

// constant
import { CODE_RETENTION_DAYS, DAY_IN_MS } from '../../common/constants/global/cleanup.constants';
import * as CONSTANTS_CODE_SMS from './constants/code-sms.constants.json';

@Injectable()
export class CodeSmsService {
  constructor(private readonly codeSmsRepository: CodeSmsRepository) {}

  // Only the latest code of a user is valid: asking for a new one replaces the previous one.
  async createCode(userId: number, code: string): Promise<void> {
    await this.codeSmsRepository.delete({ userId });
    const expiresAt = new Date(Date.now() + CONSTANTS_CODE_SMS.CODE_TTL_MINUTES * 60 * 1000);
    await this.codeSmsRepository.create({ userId, code, expiresAt });
  }

  /**
   * A code is valid once, until it expires, and for a limited number of tries: every wrong try counts and the
   * code is destroyed at the limit, so a 6-digit code cannot be brute-forced.
   */
  async verifyCode(userId: number, code: string): Promise<boolean> {
    const stored = await this.codeSmsRepository.find().where({ userId }).getOne();
    if (!stored) return false;

    if (stored.expiresAt.getTime() <= Date.now() || stored.attempts >= CONSTANTS_CODE_SMS.CODE_MAX_ATTEMPTS) {
      await this.codeSmsRepository.delete({ userId });
      return false;
    }

    if (this.sameCode(stored.code, code)) return true;

    await this.codeSmsRepository.updateById({ id: stored.id }, { attempts: () => '"attempts" + 1' });
    if (stored.attempts + 1 >= CONSTANTS_CODE_SMS.CODE_MAX_ATTEMPTS) await this.codeSmsRepository.delete({ userId });
    return false;
  }

  async deleteCodes(userId: number): Promise<void> {
    await this.codeSmsRepository.delete({ userId });
  }

  private sameCode(stored: string, received: string): boolean {
    const a = Buffer.from(stored);
    const b = Buffer.from(received);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  // Nightly cleanup (core/cleanup): deletes the codes that expired more than the retention window ago.
  async purgeExpired(): Promise<number> {
    return await this.codeSmsRepository.purgeExpiredBefore(new Date(Date.now() - CODE_RETENTION_DAYS * DAY_IN_MS));
  }
}
