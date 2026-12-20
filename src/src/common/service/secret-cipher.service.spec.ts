// libraries
import { createHmac, hkdfSync, randomBytes } from 'crypto';

// services
import { EnvironmentService } from './environment.service';
import { SecretCipherService } from './secret-cipher.service';

describe('SecretCipherService', () => {
  const original = process.env;
  const newKey = () => randomBytes(32).toString('base64');
  const OWNER = '7';
  const create = () => new SecretCipherService(new EnvironmentService());

  beforeEach(() => {
    process.env = { ...original, MFA_ENCRYPTION_KEY: newKey() };
  });

  afterAll(() => {
    process.env = original;
  });

  it('round-trips a secret and prefixes the ciphertext with its version', () => {
    const cipher = create();

    const encrypted = cipher.encrypt('a secret the app must read back', OWNER);

    expect(encrypted.startsWith('v1:')).toBe(true);
    expect(encrypted.split(':')).toHaveLength(4);
    expect(encrypted).not.toContain('a secret the app must read back');
    expect(cipher.decrypt(encrypted, OWNER)).toBe('a secret the app must read back');
  });

  it('gives a different ciphertext every time (fresh IV)', () => {
    const cipher = create();

    expect(cipher.encrypt('same', OWNER)).not.toBe(cipher.encrypt('same', OWNER));
  });

  it('fails to decrypt with another key', () => {
    const encrypted = create().encrypt('secret', OWNER);
    process.env.MFA_ENCRYPTION_KEY = newKey();

    expect(() => create().decrypt(encrypted, OWNER)).toThrow();
  });

  it('fails when the ciphertext or the tag was tampered with', () => {
    const cipher = create();
    const [version, iv, tag, data] = cipher.encrypt('secret', OWNER).split(':');
    const flip = (value: string) => `${value[0] === 'A' ? 'B' : 'A'}${value.slice(1)}`;

    expect(() => cipher.decrypt([version, iv, tag, flip(data)].join(':'), OWNER)).toThrow();
    expect(() => cipher.decrypt([version, iv, flip(tag), data].join(':'), OWNER)).toThrow();
  });

  it('fails when the ciphertext is moved to another owner (the id is bound as AAD)', () => {
    const cipher = create();
    const encrypted = cipher.encrypt('secret', '7');

    expect(cipher.decrypt(encrypted, '7')).toBe('secret');
    expect(() => cipher.decrypt(encrypted, '8')).toThrow();
  });

  it('fails when the authentication tag is truncated', () => {
    const cipher = create();
    const [version, iv, tag, data] = cipher.encrypt('secret', OWNER).split(':');
    const truncated = Buffer.from(tag, 'base64url').subarray(0, 8).toString('base64url');

    expect(() => cipher.decrypt([version, iv, truncated, data].join(':'), OWNER)).toThrow();
  });

  it('rejects an unknown version and a malformed value', () => {
    const cipher = create();
    const [, iv, tag, data] = cipher.encrypt('secret', OWNER).split(':');

    expect(() => cipher.decrypt(['v2', iv, tag, data].join(':'), OWNER)).toThrow();
    expect(() => cipher.decrypt('not-a-ciphertext', OWNER)).toThrow();
  });

  describe('keyedHash (lookup values)', () => {
    const LABEL = 'mfa-recovery-lookup';
    const SAMPLE = 'sample lookup value';
    // Independent computation of the documented construction: HKDF-SHA-256(key, label) -> HMAC-SHA-256(value), hex.
    const expected = (key: Buffer, label: string, value: string) =>
      createHmac('sha256', Buffer.from(hkdfSync('sha256', key, Buffer.alloc(0), label, 32)))
        .update(value)
        .digest('hex');

    it('matches the fixed construction for a fixed key (vector)', () => {
      const key = Buffer.alloc(32, 7);
      process.env.MFA_ENCRYPTION_KEY = key.toString('base64');

      const hash = create().keyedHash(LABEL, SAMPLE);

      expect(hash).toMatch(/^[0-9a-f]{64}$/);
      expect(hash).toBe(expected(key, LABEL, SAMPLE));
      expect(create().keyedHash(LABEL, SAMPLE)).toBe(hash);
    });

    it('gives another value for another key, another label or another input', () => {
      const cipher = create();
      const hash = cipher.keyedHash(LABEL, SAMPLE);
      process.env.MFA_ENCRYPTION_KEY = newKey();

      expect(create().keyedHash(LABEL, SAMPLE)).not.toBe(hash);
      expect(cipher.keyedHash('another-label', SAMPLE)).not.toBe(hash);
      expect(cipher.keyedHash(LABEL, `${SAMPLE}-other`)).not.toBe(hash);
    });

    it('is not an HMAC under the cipher key bytes themselves', () => {
      const key = Buffer.alloc(32, 9);
      process.env.MFA_ENCRYPTION_KEY = key.toString('base64');

      const direct = createHmac('sha256', key).update(SAMPLE).digest('hex');

      expect(create().keyedHash(LABEL, SAMPLE)).not.toBe(direct);
    });

    it('fails like the cipher when the key is missing', () => {
      delete process.env.MFA_ENCRYPTION_KEY;

      expect(() => create().keyedHash(LABEL, 'x')).toThrow('MFA_ENCRYPTION_KEY');
    });
  });

  describe('startup check', () => {
    it('does nothing while MFA_ENABLED is not true, even without a key', () => {
      delete process.env.MFA_ENCRYPTION_KEY;
      delete process.env.MFA_ENABLED;

      expect(() => create().onModuleInit()).not.toThrow();
    });

    it('refuses to start with MFA_ENABLED=true and no key', () => {
      process.env.MFA_ENABLED = 'true';
      delete process.env.MFA_ENCRYPTION_KEY;

      expect(() => create().onModuleInit()).toThrow('MFA_ENCRYPTION_KEY');
    });

    it('refuses a key that is not 32 bytes of base64', () => {
      process.env.MFA_ENABLED = 'true';
      process.env.MFA_ENCRYPTION_KEY = randomBytes(16).toString('base64');

      expect(() => create().onModuleInit()).toThrow('32 bytes');
    });

    it('starts with MFA_ENABLED=true and a valid key', () => {
      process.env.MFA_ENABLED = 'true';

      expect(() => create().onModuleInit()).not.toThrow();
    });
  });
});
