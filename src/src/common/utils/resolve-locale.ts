// constants
import { DEFAULT_LOCALE, isSupportedLocale, Locale } from '../constants/global/locale.constants';

const MAX_HEADER_LENGTH = 200;

// Picks the best supported language of an Accept-Language header ("es-CO,es;q=0.9,en;q=0.8"); anything
// else falls back to the default language.
export const resolveLocale = (header: string | undefined): Locale => {
  if (!header) return DEFAULT_LOCALE;

  const candidates = header
    .slice(0, MAX_HEADER_LENGTH)
    .split(',')
    .map((part) => {
      const [tag, ...params] = part.trim().split(';');
      const quality = params.map((param) => param.trim()).find((param) => param.startsWith('q='));
      const weight = quality ? Number(quality.slice(2)) : 1;
      return { language: tag.trim().toLowerCase().split('-')[0], weight: Number.isNaN(weight) ? 0 : weight };
    })
    .filter(({ weight }) => weight > 0)
    .sort((a, b) => b.weight - a.weight);

  return candidates.map(({ language }) => language).find(isSupportedLocale) ?? DEFAULT_LOCALE;
};
