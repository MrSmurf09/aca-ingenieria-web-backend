import type { Mock } from 'vitest';
import { ArgumentsHost, BadRequestException, HttpStatus, ServiceUnavailableException } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';

import { GlobalExceptionFilter } from './global-exception.filter';
import { runWithRequestContext } from '../context/request-context';
import { LogsErrorService } from '../../repositories/logs-error/logs-error.service';
import { ErrorMessageService } from '../service/error-message.service';
import { AppException } from '../exceptions/app.exception';
import * as CONSTANTS_GLOBAL_ERROR from '../constants/global/error.json';
import { Locale } from '../constants/global/locale.constants';
import { SHUTTING_DOWN_STATUS } from '../constants/global/shutdown.constants';
import * as sentry from '../observability/sentry';

const buildHost = (response: object, request: object) =>
  ({ switchToHttp: () => ({ getResponse: () => response, getRequest: () => request }) }) as unknown as ArgumentsHost;

describe('GlobalExceptionFilter', () => {
  const saveError = vi.fn<(entry: { requestId: string; request: string; level: string; stack: string }) => void>();
  const filter = new GlobalExceptionFilter({ saveError } as unknown as LogsErrorService, new ErrorMessageService());
  const request = {
    method: 'POST',
    originalUrl: '/api/v1/auth/login',
    body: { password: 'secret', email: 'a@b.co' },
    params: {},
    query: {},
  };
  let response: { headersSent: boolean; status: Mock; json: Mock; setHeader: Mock; getHeaders: Mock };

  beforeEach(() => {
    saveError.mockReset();
    response = {
      headersSent: false,
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
      setHeader: vi.fn(),
      getHeaders: vi.fn().mockReturnValue({}),
    };
  });

  const runAs = (locale: Locale, exception: unknown) =>
    runWithRequestContext({ requestId: 'req-1', method: 'POST', url: '/x', startTime: process.hrtime(), locale }, () =>
      filter.catch(exception, buildHost(response, request))
    );

  it('answers with requestId and errorCode, and persists a redacted request', () => {
    runAs('en', new AppException(CONSTANTS_GLOBAL_ERROR.credentialAuth, HttpStatus.BAD_REQUEST));

    expect(response.status).toHaveBeenCalledWith(400);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        errorCode: 'GLOBAL-001',
        message: CONSTANTS_GLOBAL_ERROR.credentialAuth.messages.en,
        requestId: 'req-1',
      })
    );
    const saved = saveError.mock.calls[0][0];
    expect(saved.requestId).toBe('req-1');
    expect(saved.level).toBe('warn');
    expect(saved.request).not.toContain('secret');
  });

  it('answers in the language of the request but always logs in the default language', () => {
    runAs('es', new AppException(CONSTANTS_GLOBAL_ERROR.credentialAuth, HttpStatus.BAD_REQUEST));

    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({ errorCode: 'GLOBAL-001', message: CONSTANTS_GLOBAL_ERROR.credentialAuth.messages.es })
    );
    const saved = saveError.mock.calls[0][0] as unknown as { message: string; errorCode: string };
    expect(saved.message).toBe(CONSTANTS_GLOBAL_ERROR.credentialAuth.messages.en);
    expect(saved.errorCode).toBe('GLOBAL-001');
  });

  it('answers an expected 5xx without storing it in log_error', () => {
    runAs(
      'en',
      new AppException(CONSTANTS_GLOBAL_ERROR.credentialAuth, HttpStatus.SERVICE_UNAVAILABLE, {
        retryAfterSeconds: 60,
        expected: true,
      })
    );

    expect(response.status).toHaveBeenCalledWith(503);
    expect(response.setHeader).toHaveBeenCalledWith('Retry-After', '60');
    expect(saveError).not.toHaveBeenCalled();
  });

  it('sends a 5xx to Sentry but not the 503 of /ready while the app drains', () => {
    const capture = vi.spyOn(sentry, 'captureServerError').mockImplementation(() => undefined);

    runAs('en', new ServiceUnavailableException({ status: SHUTTING_DOWN_STATUS }));
    expect(response.status).toHaveBeenCalledWith(503);
    expect(capture).not.toHaveBeenCalled();

    runAs('en', new ServiceUnavailableException({ status: 'unavailable' }));
    expect(capture).toHaveBeenCalledTimes(1);
    capture.mockRestore();
  });

  it('does not invent an errorCode for exceptions that are not AppException', () => {
    runAs('en', new BadRequestException('USER-001 looks like a code but is plain text'));

    const [body] = response.json.mock.calls[0] as [{ errorCode?: string; message: string }];
    expect(body.errorCode).toBeUndefined();
    expect(body.message).toBe('USER-001 looks like a code but is plain text');
  });

  it('reports the throttler exception with the too-many-attempts code', () => {
    runAs('es', new ThrottlerException());

    expect(response.status).toHaveBeenCalledWith(429);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({ errorCode: 'GLOBAL-003', message: CONSTANTS_GLOBAL_ERROR.tooManyAttempts.messages.es })
    );
  });

  it('hides the message of unexpected errors from the client but keeps the stack in the log', () => {
    filter.catch(new Error('db password leaked'), buildHost(response, request));

    expect(response.status).toHaveBeenCalledWith(500);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: CONSTANTS_GLOBAL_ERROR.internalServerError.messages.en })
    );
    const saved = saveError.mock.calls[0][0];
    expect(saved.level).toBe('error');
    expect(saved.stack).toContain('Error: db password leaked');
  });

  it('answers unexpected errors with the generic text of the request language and its own code', () => {
    runAs('es', new Error('db password leaked'));

    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        errorCode: 'GLOBAL-004',
        message: CONSTANTS_GLOBAL_ERROR.internalServerError.messages.es,
      })
    );
    const saved = saveError.mock.calls[0][0] as unknown as { message: string; stack: string };
    expect(saved.message).toBe('Internal server error');
    expect(saved.stack).toContain('db password leaked');
  });

  it('re-sends the throttler wait, set under a named-throttler header, as Retry-After', () => {
    response.getHeaders.mockReturnValue({ 'retry-after-account': '42', 'content-type': 'application/json' });

    filter.catch(new ThrottlerException(), buildHost(response, request));

    expect(response.setHeader).toHaveBeenCalledWith('Retry-After', '42');
  });

  it('sends Retry-After when the exception says how long to wait (login lockout)', () => {
    const exception = new AppException(CONSTANTS_GLOBAL_ERROR.tooManyAttempts, HttpStatus.TOO_MANY_REQUESTS, {
      retryAfterSeconds: 180,
    });

    filter.catch(exception, buildHost(response, request));

    expect(response.status).toHaveBeenCalledWith(429);
    expect(response.setHeader).toHaveBeenCalledWith('Retry-After', '180');
    expect(response.json).toHaveBeenCalledWith(expect.objectContaining({ errorCode: 'GLOBAL-003' }));
  });
});
