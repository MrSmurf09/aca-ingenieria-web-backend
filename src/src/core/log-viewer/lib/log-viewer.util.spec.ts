// utils
import { safeJson, safeUrl, startOfDay, startOfNextDay } from './log-viewer.util';

describe('log viewer utils', () => {
  describe('days in Bogota time', () => {
    it('starts a day at 05:00 UTC, five hours behind', () => {
      expect(startOfDay('2026-12-26').toISOString()).toBe('2026-12-26T05:00:00.000Z');
    });

    it('ends a day where the next one starts', () => {
      expect(startOfNextDay('2026-12-31').toISOString()).toBe('2027-01-01T05:00:00.000Z');
    });
  });

  describe('safeJson', () => {
    it('answers null for an empty column', () => {
      expect(safeJson(null)).toBeNull();
      expect(safeJson('')).toBeNull();
    });

    it('masks secrets at any depth, whatever the case, even if the row was stored without redacting', () => {
      const stored = JSON.stringify({
        email: 'a@b.com',
        password: 'plain', // pragma: allowlist secret
        nested: { RefreshToken: 'abc', items: [{ code: '123456', keep: 1 }] },
        Authorization: 'Bearer abc',
        credentialAuth: 'plain-value', // pragma: allowlist secret
        otpauthUrl: 'otpauth://totp/x',
      });

      expect(safeJson(stored)).toEqual({
        email: 'a@b.com',
        password: '[REDACTED]',
        nested: { RefreshToken: '[REDACTED]', items: [{ code: '[REDACTED]', keep: 1 }] },
        Authorization: '[REDACTED]',
        credentialAuth: '[REDACTED]',
        otpauthUrl: '[REDACTED]',
      });
    });

    it('never returns text that is not JSON', () => {
      expect(safeJson('password=hunter2')).toBe('[UNREADABLE]'); // pragma: allowlist secret
    });
  });

  describe('safeUrl', () => {
    it('masks sensitive query parameters and keeps the rest', () => {
      expect(safeUrl('/x?token=abc&page=2')).toBe('/x?token=[REDACTED]&page=2');
      expect(safeUrl(null)).toBeNull();
    });
  });
});
