import { resolveLocale } from './resolve-locale';

describe('resolveLocale', () => {
  it.each([
    [undefined, 'en'],
    ['', 'en'],
    ['es', 'es'],
    ['es-CO,es;q=0.9,en;q=0.8', 'es'],
    ['en-US,en;q=0.9', 'en'],
    ['fr-FR,fr;q=0.9,es;q=0.5', 'es'],
    ['fr', 'en'],
    ['*', 'en'],
    ['es;q=0,en', 'en'],
    ['es;q=abc', 'en'],
    ['en;q=0.5,es;q=0.9', 'es'],
  ])('maps %p to %p', (header, expected) => {
    expect(resolveLocale(header)).toBe(expected);
  });
});
