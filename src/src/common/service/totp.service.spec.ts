// libraries
import { Secret } from 'otpauth';

// services
import { EnvironmentService } from './environment.service';
import { TotpService } from './totp.service';

// RFC 6238 Appendix B: SHA-1 secret "12345678901234567890", 30 s steps. The RFC lists 8 digits; the 6 digits are the
// last 6 of each (same truncation, mod 10^6).
const RFC_SECRET = new Secret({ buffer: new TextEncoder().encode('12345678901234567890').buffer }).base32;
const VECTORS: [number, string, number][] = [
  [59, '287082', 1],
  [1111111109, '081804', 37037036],
  [1111111111, '050471', 37037037],
  [1234567890, '005924', 41152263],
  [2000000000, '279037', 66666666],
];

describe('TotpService', () => {
  const original = process.env;
  const service = new TotpService(new EnvironmentService());

  beforeEach(() => {
    process.env = { ...original };
  });

  afterAll(() => {
    process.env = original;
  });

  it.each(VECTORS)('accepts the RFC 6238 code of second %i and returns its step', (seconds, code, step) => {
    expect(service.verify(RFC_SECRET, code, seconds * 1000)).toBe(step);
  });

  it('accepts a code one step before or after, not two', () => {
    const at = 1111111111 * 1000;
    expect(service.verify(RFC_SECRET, '081804', at)).toBe(37037036);
    expect(service.verify(RFC_SECRET, '050471', at - 30_000)).toBe(37037037);
    expect(service.verify(RFC_SECRET, '050471', at + 30_000)).toBe(37037037);
    expect(service.verify(RFC_SECRET, '081804', at + 30_000)).toBeNull();
    expect(service.verify(RFC_SECRET, '287082', at)).toBeNull();
  });

  it('rejects codes of the wrong length or shape without checking them', () => {
    const at = 59 * 1000;
    expect(service.verify(RFC_SECRET, '28708', at)).toBeNull();
    expect(service.verify(RFC_SECRET, '2870820', at)).toBeNull();
    expect(service.verify(RFC_SECRET, '94287082', at)).toBeNull();
    expect(service.verify(RFC_SECRET, '28708a', at)).toBeNull();
    expect(service.verify(RFC_SECRET, '', at)).toBeNull();
    expect(service.verify(RFC_SECRET, ' 287082', at)).toBeNull();
  });

  it('generates a different Base32 secret of 160 bits each time', () => {
    const first = service.generateSecret();
    const second = service.generateSecret();

    expect(first).toMatch(/^[A-Z2-7]{32}$/);
    expect(first).not.toBe(second);
  });

  it('builds the otpauth URI with the issuer from MFA_ISSUER and the account', () => {
    process.env.MFA_ISSUER = 'Acme Portal';

    const uri = new URL(service.buildUri(RFC_SECRET, 'ada@example.com'));

    expect(uri.protocol).toBe('otpauth:');
    expect(uri.hostname).toBe('totp');
    expect(decodeURIComponent(uri.pathname)).toBe('/Acme Portal:ada@example.com');
    expect(uri.searchParams.get('secret')).toBe(RFC_SECRET);
    expect(uri.searchParams.get('issuer')).toBe('Acme Portal');
    expect(uri.searchParams.get('digits')).toBe('6');
    expect(uri.searchParams.get('period')).toBe('30');
  });

  it('falls back to the default issuer', () => {
    delete process.env.MFA_ISSUER;

    expect(new URL(service.buildUri(RFC_SECRET, 'a@b.co')).searchParams.get('issuer')).toBe('base-nestjs-ts');
  });
});
