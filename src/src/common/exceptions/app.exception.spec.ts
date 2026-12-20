import { HttpStatus } from '@nestjs/common';

import { AppException } from './app.exception';

describe('AppException', () => {
  const entry = { code: 'TEST-001', messages: { en: 'English text.', es: 'Texto en español.' } };

  it('exposes the code and the status, with the default-language text as message', () => {
    const exception = new AppException(entry, HttpStatus.CONFLICT);

    expect(exception.code).toBe('TEST-001');
    expect(exception.getStatus()).toBe(409);
    expect(exception.message).toBe('English text.');
  });

  it('carries retryAfterSeconds in the body and the cause', () => {
    const cause = new Error('boom');
    const exception = new AppException(entry, HttpStatus.TOO_MANY_REQUESTS, { retryAfterSeconds: 30, cause });

    expect(exception.getResponse()).toMatchObject({ code: 'TEST-001', retryAfterSeconds: 30 });
    expect(exception.cause).toBe(cause);
  });
});
