import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { SUPPORTED_LOCALES } from './global/locale.constants';

const SOURCE_ROOT = join(__dirname, '..', '..');
const CATALOG_FILE = /(^error\.json|^error-message\.json|\.errors\.json)$/;

const catalogs = readdirSync(SOURCE_ROOT, { recursive: true, encoding: 'utf8' })
  .filter((file) => CATALOG_FILE.test(file.split(/[\\/]/).pop() ?? ''))
  .map((file) => ({
    file,
    entries: Object.entries(
      JSON.parse(readFileSync(join(SOURCE_ROOT, file), 'utf8')) as Record<
        string,
        { code?: string; messages?: Record<string, string> }
      >
    ),
  }));

describe('error catalogs', () => {
  it('finds the catalogs', () => {
    expect(catalogs.length).toBeGreaterThan(0);
  });

  it.each(catalogs.flatMap(({ file, entries }) => entries.map(([key, entry]) => [`${file} > ${key}`, entry] as const)))(
    '%s has a code and a text for every supported language',
    (_name, entry) => {
      expect(entry.code).toMatch(/^[A-Z]+(-[A-Z]+)*-\d{3}$/);
      for (const locale of SUPPORTED_LOCALES) {
        expect(entry.messages?.[locale]?.trim()).toBeTruthy();
      }
    }
  );

  it('does not repeat a code across catalogs', () => {
    const codes = catalogs.flatMap(({ entries }) => entries.map(([, entry]) => entry.code));
    expect(new Set(codes).size).toBe(codes.length);
  });
});
