import { maskEmail, redact, redactText, redactToJson, redactUrl } from './redact';

describe('redact', () => {
  it('masks sensitive keys at any depth, case-insensitive', () => {
    const result = redact({
      email: 'a@b.co',
      Password: 'x',
      nested: { 'credential-auth': 'y', list: [{ accessToken: 'z' }] },
      code: '1234',
    });

    expect(result).toEqual({
      email: 'a@b.co',
      Password: '[REDACTED]',
      nested: { 'credential-auth': '[REDACTED]', list: [{ accessToken: '[REDACTED]' }] },
      code: '[REDACTED]',
    });
  });

  it('masks refresh tokens and verification codes sent in a request (AC12)', () => {
    const redacted = JSON.stringify(redact({ body: { refreshToken: 'abc', code: '123456', email: 'a@b.co' } }));

    expect(redacted).not.toContain('abc');
    expect(redacted).not.toContain('123456');
    expect(redacted).toContain('a@b.co');
  });

  it('masks the two-step verification secrets: recovery codes, the otpauth URI and the TOTP secret', () => {
    const redacted = JSON.stringify(
      redact({
        recoveryCodes: ['AAAAA-BBBBB'],
        otpauthUri: 'otpauth://totp/x?secret=ABC',
        secret: 'ABC',
        challengeToken: 't',
      })
    );

    expect(redacted).not.toContain('AAAAA');
    expect(redacted).not.toContain('otpauth://');
    expect(redacted).not.toContain('ABC');
    expect(redacted).not.toContain('"t"');
  });

  it('does not mask keys that only contain "code" as a fragment', () => {
    expect(redact({ postalCode: '110111' })).toEqual({ postalCode: '110111' });
  });

  it('truncates very long strings', () => {
    const result = redact({ big: 'a'.repeat(20_000) }) as { big: string };
    expect(result.big.endsWith('[TRUNCATED]')).toBe(true);
    expect(result.big.length).toBeLessThan(10_100);
  });

  it('never throws on circular structures', () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(() => redactToJson(circular)).not.toThrow();
  });

  it('returns null for empty values', () => {
    expect(redactToJson(undefined)).toBeNull();
  });
});

describe('maskEmail', () => {
  it('masks the local part', () => {
    expect(maskEmail('user@example.com')).toBe('us***@example.com');
  });

  it('returns null when it is not an email', () => {
    expect(maskEmail(undefined)).toBeNull();
    expect(maskEmail('nope')).toBeNull();
  });
});

describe('redactUrl', () => {
  it('masks sensitive query values and keeps the rest', () => {
    expect(redactUrl('/auth/verify?code=123456&page=2&access_token=abc')).toBe(
      '/auth/verify?code=[REDACTED]&page=2&access_token=[REDACTED]'
    );
  });

  it('returns urls without query unchanged and tolerates malformed escapes', () => {
    expect(redactUrl('/users/1')).toBe('/users/1');
    expect(redactUrl('/x?%E0%A4%A=1&token=z')).toBe('/x?%E0%A4%A=1&token=[REDACTED]');
  });

  describe('redactText', () => {
    it.each([
      ['password=hunter2&name=Ana', 'password=[REDACTED]&name=Ana'], // pragma: allowlist secret
      ['{"email":"a@b.co","password":"hunter2"}', '{"email":"a@b.co","password":"[REDACTED]"}'], // pragma: allowlist secret
      [
        'Unexpected token in {"refreshToken": "abc.def"} at 12',
        'Unexpected token in {"refreshToken": "[REDACTED]"} at 12',
      ],
      ['code: 123456 expired', 'code: [REDACTED] expired'],
      ['credential-auth=some-value sent', 'credential-auth=[REDACTED] sent'], // pragma: allowlist secret
      ['header Authorization: Bearer abc123.def', 'header Authorization: [REDACTED]'],
      ['sent eyJhbGciOiJIUzI1NiJ9.eyJpZCI6MX0.c2lnbmF0dXJl now', 'sent [REDACTED] now'],
    ])('masks the secret in %s', (input, expected) => {
      expect(redactText(input)).toBe(expected);
    });

    it('masks a value with an escaped quote inside, and a value whose quote is never closed', () => {
      expect(redactText('{"password":"ab\\"cd","email":"a@b.co"}')).toBe('{"password":"[REDACTED]","email":"a@b.co"}'); // pragma: allowlist secret
      expect(redactText('{"password":"abc\nnext line')).toBe('{"password":"[REDACTED]\nnext line'); // pragma: allowlist secret
    });

    it('masks the key of any case and with a prefix, and ignores a key that only contains the word code', () => {
      expect(redactText('RefreshToken=abc')).toBe('RefreshToken=[REDACTED]');
      expect(redactText('errorCode: USER-004')).toBe('errorCode: USER-004');
    });

    it('stays fast on a long run of word characters and on a long text', () => {
      const started = Date.now();
      redactText('a'.repeat(50_000));
      redactText(`password${'x'.repeat(50_000)}`);
      redactText('"'.repeat(50_000));
      redactText('a=b '.repeat(20_000));
      redactText('a:'.repeat(5_000));
      redactText(`a${' '.repeat(30_000)}`);

      expect(Date.now() - started).toBeLessThan(500);
    });

    it('masks a value whose key lost one of its quotes in a cut text', () => {
      expect(redactText('password":"hunter2"')).toBe('password":"[REDACTED]"'); // pragma: allowlist secret
      expect(redactText('{password":"hunter2"}')).toBe('{password":"[REDACTED]"}'); // pragma: allowlist secret
      expect(redactText('{"password:"hunter2"}')).toBe('{"password:"[REDACTED]"}'); // pragma: allowlist secret
    });

    it('masks the text inside the strings of structured data', () => {
      expect(redact({ message: 'failed near {"password":"hunter2"}' })).toEqual({
        // pragma: allowlist secret
        message: 'failed near {"password":"[REDACTED]"}',
      });
    });

    it('finds a secret key that follows a plain word and a colon', () => {
      expect(redactText('Error: refreshToken=abc123 failed')).toBe('Error: refreshToken=[REDACTED] failed');
    });

    it('truncates a text longer than the limit before looking for secrets', () => {
      expect(redactText('x'.repeat(10_050)).endsWith('[TRUNCATED]')).toBe(true);
    });

    it('leaves text that has no secret as it is', () => {
      const text =
        'GET /api/v1/user/9 -> 404 The user was not found. errorCode: USER-004 at Object.<anonymous> (file.ts:10:5)';

      expect(redactText(text)).toBe(text);
    });
  });
});
