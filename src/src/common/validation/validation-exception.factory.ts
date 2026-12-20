// libraries
import { HttpStatus } from '@nestjs/common';
import { ValidationError } from 'class-validator';

// context
import { getRequestContext } from '../context/request-context';

// constants
import { DEFAULT_LOCALE, Locale } from '../constants/global/locale.constants';
import * as CONSTANTS_GLOBAL_ERROR from '../constants/global/error.json';
import * as VALIDATION_MESSAGES from '../constants/global/validation-messages.json';

// exceptions
import { AppException } from '../exceptions/app.exception';

export interface ValidationDetail {
  field: string;
  constraint: string;
  message: string;
}

const catalog: Record<string, Record<Locale, string> | undefined> = VALIDATION_MESSAGES;

// Catalog text for the constraint in the request language. A constraint outside the catalog keeps class-validator's
// own (English) text, so a detail never has an empty message. The submitted value is never part of a message.
function resolveMessage(field: string, constraint: string, fallback: string, locale: Locale): string {
  const template = catalog[constraint]?.[locale];
  return template ? template.replace('{{field}}', field) : fallback;
}

// Children are nested properties (and list positions): their paths are joined with dots, e.g. `overrides.0.effect`.
function flatten(errors: ValidationError[], locale: Locale, parentPath = ''): ValidationDetail[] {
  return errors.flatMap((error) => {
    const field = parentPath ? `${parentPath}.${error.property}` : error.property;
    const own = Object.entries(error.constraints ?? {}).map(([constraint, fallback]) => ({
      field,
      constraint,
      message: resolveMessage(field, constraint, fallback, locale),
    }));
    return [...own, ...flatten(error.children ?? [], locale, field)];
  });
}

// `exceptionFactory` of the global ValidationPipe: a 400 in the catalog's envelope with one detail per failed
// constraint, so a client can show each message next to its field.
export function createValidationException(errors: ValidationError[]): AppException {
  const locale = getRequestContext()?.locale ?? DEFAULT_LOCALE;
  return new AppException(CONSTANTS_GLOBAL_ERROR.validation, HttpStatus.BAD_REQUEST, {
    details: flatten(errors, locale),
  });
}
