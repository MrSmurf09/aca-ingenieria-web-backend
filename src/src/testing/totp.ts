// libraries
import { Secret, TOTP } from 'otpauth';

// constant
import { TOTP_ALGORITHM, TOTP_DIGITS, TOTP_PERIOD_SECONDS } from '../common/constants/global/mfa.constants';

// The code an authenticator app would show for a Base32 secret, `steps` periods from now (0 = the current one).
export function totpCode(secret: string, steps = 0): string {
  const totp = new TOTP({
    algorithm: TOTP_ALGORITHM,
    digits: TOTP_DIGITS,
    period: TOTP_PERIOD_SECONDS,
    secret: Secret.fromBase32(secret),
  });
  return totp.generate({ timestamp: Date.now() + steps * TOTP_PERIOD_SECONDS * 1000 });
}
