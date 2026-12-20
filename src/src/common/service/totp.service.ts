// libraries
import { Injectable } from '@nestjs/common';
import { Secret, TOTP } from 'otpauth';

// services
import { EnvironmentService } from './environment.service';

// constants
import {
  MFA_DEFAULT_ISSUER,
  MFA_ISSUER_ENV,
  TOTP_ALGORITHM,
  TOTP_DIGITS,
  TOTP_PERIOD_SECONDS,
  TOTP_SECRET_BYTES,
  TOTP_WINDOW_STEPS,
} from '../constants/global/mfa.constants';

const CODE_SHAPE = new RegExp(`^\\d{${TOTP_DIGITS}}$`);

/**
 * TOTP (RFC 6238) over the `otpauth` library; swapping the library touches this file only. SHA-1, 6 digits and 30
 * seconds are what authenticator apps support. The caller keeps the last accepted step to refuse a replay (§5.2).
 */
@Injectable()
export class TotpService {
  constructor(private readonly environmentService: EnvironmentService) {}

  // 160 bits, Base32 (what the apps ask for when the QR cannot be scanned).
  generateSecret(): string {
    return new Secret({ size: TOTP_SECRET_BYTES }).base32;
  }

  // The `otpauth://` URI the QR code carries.
  buildUri(secret: string, account: string): string {
    return this.totp(secret, account).toString();
  }

  // The step (counter) the code belongs to, or null. Anything that is not exactly 6 digits is refused before any math.
  verify(secret: string, code: string, timestamp: number = Date.now()): number | null {
    if (!CODE_SHAPE.test(code)) return null;
    const delta = this.totp(secret).validate({ token: code, timestamp, window: TOTP_WINDOW_STEPS });
    if (delta === null) return null;
    return Math.floor(timestamp / 1000 / TOTP_PERIOD_SECONDS) + delta;
  }

  private totp(secret: string, account = 'account'): TOTP {
    return new TOTP({
      issuer: this.environmentService.get(MFA_ISSUER_ENV) || MFA_DEFAULT_ISSUER,
      label: account,
      algorithm: TOTP_ALGORITHM,
      digits: TOTP_DIGITS,
      period: TOTP_PERIOD_SECONDS,
      secret: Secret.fromBase32(secret),
    });
  }
}
