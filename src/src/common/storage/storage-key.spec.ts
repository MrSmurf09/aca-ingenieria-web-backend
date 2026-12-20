// libraries
import { buildStorageKey, extensionOf } from './storage-key';

// constants
import * as FILE_PURPOSE from '../constants/global/file-purposes.json';

describe('buildStorageKey', () => {
  const now = new Date('2026-10-29T12:00:00Z');

  it('builds <purpose>/<yyyy>/<mm>/<uuid>.<ext> from the purpose and the detected type only', () => {
    expect(buildStorageKey('image/png', FILE_PURPOSE.AVATAR, now)).toMatch(/^avatar\/2026\/10\/[0-9a-f-]{36}\.png$/);
    expect(buildStorageKey('application/pdf', FILE_PURPOSE.GENERAL, now)).toMatch(/^general\/2026\/10\/.*\.pdf$/);
  });

  it('never repeats a key', () => {
    expect(buildStorageKey('image/png', FILE_PURPOSE.GENERAL, now)).not.toBe(
      buildStorageKey('image/png', FILE_PURPOSE.GENERAL, now)
    );
  });

  it('never contains client input or path traversal (AC4)', () => {
    const key = buildStorageKey('image/png', FILE_PURPOSE.GENERAL, now);
    expect(key).not.toContain('..');
    expect(key).not.toContain('\\');
    expect(key.startsWith('/')).toBe(false);
  });

  it('throws for a purpose outside the list, so a client value can never become a path segment', () => {
    expect(() => buildStorageKey('image/png', '../etc', now)).toThrow(/purpose/i);
    expect(() => buildStorageKey('image/png', 'documents', now)).toThrow(/purpose/i);
  });

  it('throws for a type with no known extension', () => {
    expect(() => buildStorageKey('text/html', FILE_PURPOSE.GENERAL, now)).toThrow();
    expect(extensionOf('text/html')).toBeNull();
  });
});
