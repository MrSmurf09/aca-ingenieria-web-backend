// libraries
import { Injectable, OnModuleInit } from '@nestjs/common';
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'crypto';

// services
import { EnvironmentService } from './environment.service';

// constants
import {
  MFA_CIPHER_IV_BYTES,
  MFA_CIPHER_VERSION,
  MFA_ENABLED_ENV,
  MFA_ENCRYPTION_KEY_BYTES,
  MFA_ENCRYPTION_KEY_ENV,
} from '../constants/global/mfa.constants';

const ALGORITHM = 'aes-256-gcm';
const AUTH_TAG_BYTES = 16;
const ENCODING = 'base64url';

/**
 * Reversible encryption for secrets the app must read back (a TOTP secret): AES-256-GCM with a random IV. The stored
 * value is `v1:<iv>:<tag>:<data>`; the version lets a later key or algorithm coexist with the rows already stored.
 * The owner (the user id) is bound as additional authenticated data, so a ciphertext copied to another row fails to
 * decrypt; nothing was released before the AAD, so `v1` already includes it. The key is MFA_ENCRYPTION_KEY (32 bytes, base64), never derived from SECRET_KEY: rotating the JWT secret must not
 * lock every enrolled user out. Tampered data or a wrong key fail loudly, they never decrypt to garbage.
 */
@Injectable()
export class SecretCipherService implements OnModuleInit {
  private cachedKey?: Buffer;

  constructor(private readonly environmentService: EnvironmentService) {}

  // Like SECRET_KEY: with the second factor on, a missing or malformed key stops the app at start, not at the first enrollment.
  onModuleInit(): void {
    if (this.environmentService.getBoolean(MFA_ENABLED_ENV, false)) this.key();
  }

  encrypt(plain: string, aad: string): string {
    const iv = randomBytes(MFA_CIPHER_IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.key(), iv, { authTagLength: AUTH_TAG_BYTES });
    cipher.setAAD(Buffer.from(aad, 'utf8'));
    const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    return [
      MFA_CIPHER_VERSION,
      iv.toString(ENCODING),
      cipher.getAuthTag().toString(ENCODING),
      data.toString(ENCODING),
    ].join(':');
  }

  decrypt(stored: string, aad: string): string {
    const [version, iv, tag, data, ...rest] = stored.split(':');
    if (version !== MFA_CIPHER_VERSION || !iv || !tag || data === undefined || rest.length > 0) {
      throw new Error('Unsupported ciphertext format.');
    }
    const decipher = createDecipheriv(ALGORITHM, this.key(), Buffer.from(iv, ENCODING), {
      authTagLength: AUTH_TAG_BYTES,
    });
    decipher.setAAD(Buffer.from(aad, 'utf8'));
    decipher.setAuthTag(Buffer.from(tag, ENCODING));
    return Buffer.concat([decipher.update(Buffer.from(data, ENCODING)), decipher.final()]).toString('utf8');
  }

  // Deterministic keyed hash (hex HMAC-SHA-256) for a database lookup column: the key is derived with HKDF-SHA-256 from
  // the same MFA_ENCRYPTION_KEY and the label, so no extra variable exists and the cipher key bytes are never used
  // directly. Rotating the key changes every value.
  keyedHash(label: string, value: string): string {
    const derived = Buffer.from(hkdfSync('sha256', this.key(), Buffer.alloc(0), label, MFA_ENCRYPTION_KEY_BYTES));
    return createHmac('sha256', derived).update(value, 'utf8').digest('hex');
  }

  private key(): Buffer {
    if (this.cachedKey) return this.cachedKey;
    const raw = this.environmentService.getRequired(MFA_ENCRYPTION_KEY_ENV);
    const key = Buffer.from(raw, 'base64');
    if (key.length !== MFA_ENCRYPTION_KEY_BYTES) {
      throw new Error(
        `Environment variable ${MFA_ENCRYPTION_KEY_ENV} must be ${MFA_ENCRYPTION_KEY_BYTES} bytes encoded in base64 (e.g. \`openssl rand -base64 32\`).`
      );
    }
    this.cachedKey = key;
    return key;
  }
}
