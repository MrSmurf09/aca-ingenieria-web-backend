// libraries
import { HttpStatus } from '@nestjs/common';
import { ValidationError } from 'class-validator';

// context
import { runWithRequestContext } from '../context/request-context';

// constants
import { Locale } from '../constants/global/locale.constants';

// exceptions
import { AppException } from '../exceptions/app.exception';

// validation
import { createValidationException } from './validation-exception.factory';

const error = (property: string, constraints?: Record<string, string>, children?: ValidationError[]) =>
  Object.assign(new ValidationError(), { property, constraints, children });

const inLocale = <T>(locale: Locale, callback: () => T): T =>
  runWithRequestContext({ requestId: 'test', method: 'POST', url: '/', locale, startTime: [0, 0] }, callback);

describe('createValidationException', () => {
  it('answers 400 VALIDATION-001 with one detail per failed constraint, in the request language (AC1)', () => {
    const exception = inLocale('es', () =>
      createValidationException([error('email', { isEmail: 'email must be an email' })])
    );

    expect(exception).toBeInstanceOf(AppException);
    expect(exception.getStatus()).toBe(HttpStatus.BAD_REQUEST);
    expect(exception.code).toBe('VALIDATION-001');
    expect(exception.settings.details).toEqual([
      { field: 'email', constraint: 'isEmail', message: 'email debe ser un correo electrónico válido.' },
    ]);
  });

  it('uses the English catalog when the request asks for English', () => {
    const exception = inLocale('en', () =>
      createValidationException([error('email', { isEmail: 'email must be an email' })])
    );

    expect(exception.settings.details?.[0].message).toBe('email must be a valid email address.');
  });

  it('reports nested errors with the dotted path (AC2)', () => {
    const exception = inLocale('en', () =>
      createValidationException([
        error('overrides', undefined, [error('0', undefined, [error('permissionId', { min: 'x' })])]),
      ])
    );

    expect(exception.settings.details?.map((detail) => detail.field)).toEqual(['overrides.0.permissionId']);
  });

  it('falls back to the library message for a constraint outside the catalog, never an empty one (AC3)', () => {
    const exception = inLocale('es', () =>
      createValidationException([error('code', { isCustomThing: 'code is not custom enough' })])
    );

    expect(exception.settings.details).toEqual([
      { field: 'code', constraint: 'isCustomThing', message: 'code is not custom enough' },
    ]);
  });

  it('names the unknown-property constraint whitelistValidation (AC4)', () => {
    const exception = inLocale('en', () =>
      createValidationException([error('isAdmin', { whitelistValidation: 'property isAdmin should not exist' })])
    );

    expect(exception.settings.details?.[0]).toMatchObject({ field: 'isAdmin', constraint: 'whitelistValidation' });
  });

  it('uses the default language outside a request', () => {
    const exception = createValidationException([error('email', { isEmail: 'email must be an email' })]);

    expect(exception.settings.details?.[0].message).toBe('email must be a valid email address.');
  });
});
