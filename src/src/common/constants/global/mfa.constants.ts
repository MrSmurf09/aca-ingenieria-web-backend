// Environment variables of the two-step verification (all optional while it is off).
export const MFA_ENABLED_ENV = 'MFA_ENABLED';
export const MFA_ENCRYPTION_KEY_ENV = 'MFA_ENCRYPTION_KEY';
export const MFA_ISSUER_ENV = 'MFA_ISSUER';

// Label the authenticator app shows next to the account when MFA_ISSUER is not set.
export const MFA_DEFAULT_ISSUER = 'base-nestjs-ts';

// AES-256-GCM key (decoded from base64) and the prefix of the stored ciphertext: `v1:<iv>:<tag>:<data>`. The prefix
// lets a later key or algorithm coexist with the rows already stored.
export const MFA_ENCRYPTION_KEY_BYTES = 32;
export const MFA_CIPHER_VERSION = 'v1';
export const MFA_CIPHER_IV_BYTES = 12;

// HKDF label of the key behind the recovery code lookup column: derived from MFA_ENCRYPTION_KEY, never the cipher key itself.
export const MFA_RECOVERY_LOOKUP_LABEL = 'mfa-recovery-lookup';

// TOTP (RFC 6238) as authenticator apps support it: SHA-1, 6 digits, 30 seconds; one step of clock drift either way.
export const TOTP_ALGORITHM = 'SHA1';
export const TOTP_DIGITS = 6;
export const TOTP_PERIOD_SECONDS = 30;
export const TOTP_WINDOW_STEPS = 1;
export const TOTP_SECRET_BYTES = 20;

// Recovery codes: 10 per enrollment, 10 characters of Base32 shown as XXXXX-XXXXX (50 bits).
export const RECOVERY_CODE_COUNT = 10;
export const RECOVERY_CODE_CHARACTERS = 10;
export const RECOVERY_CODE_ALPHABET =
  Array.from({ length: 26 }, (_, index) => String.fromCharCode(65 + index)).join('') + '234567';

// The challenge between the first and the second factor: opaque, stored in Redis under the hash of the token.
export const MFA_CHALLENGE_PREFIX = 'mfa:challenge:';
export const MFA_CHALLENGE_TTL_SECONDS = 300;
export const MFA_CHALLENGE_MAX_ATTEMPTS = 5;
