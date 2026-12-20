// libraries
import { Injectable } from '@nestjs/common';

// constants
import { DEFAULT_LOCALE, Locale } from '../constants/global/locale.constants';

// exceptions
import { ErrorEntry } from '../exceptions/app.exception';

// The only place that turns a catalog entry into text, so the engine can change (e.g. nestjs-i18n) without
// touching the throw sites.
@Injectable()
export class ErrorMessageService {
  resolve(entry: ErrorEntry, locale: Locale = DEFAULT_LOCALE, params: Record<string, string | number> = {}): string {
    const template = entry.messages[locale] ?? entry.messages[DEFAULT_LOCALE];
    return template.replace(/\{(\w+)\}/g, (placeholder, name: string) =>
      name in params ? String(params[name]) : placeholder
    );
  }
}
