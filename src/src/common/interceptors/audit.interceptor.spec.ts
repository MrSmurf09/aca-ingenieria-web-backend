import { CallHandler, ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { lastValueFrom, of, throwError } from 'rxjs';

import { AuditInterceptor } from './audit.interceptor';
import { runWithRequestContext, setRequestUser } from '../context/request-context';
import { LogService } from '../../repositories/log/log.service';

const buildContext = (request: object) =>
  ({
    getHandler: () => undefined,
    switchToHttp: () => ({ getRequest: () => request, getResponse: () => ({ statusCode: 201 }) }),
  }) as unknown as ExecutionContext;

describe('AuditInterceptor', () => {
  const createLog =
    vi.fn<
      (entry: { status: string; body: string; actor: string | null; userId: number | null; statusCode: number }) => void
    >();
  const getMetadata = vi.fn();
  const interceptor = new AuditInterceptor(
    { get: getMetadata } as unknown as Reflector,
    {
      createLog,
    } as unknown as LogService
  );
  const request = {
    method: 'POST',
    originalUrl: '/api/v1/auth/login',
    body: { email: 'user@example.com', password: 'secret' },
    params: {},
    query: {},
  };

  beforeEach(() => {
    createLog.mockReset();
    getMetadata.mockReset();
  });

  it('does nothing when the handler is not marked with @Audit', async () => {
    getMetadata.mockReturnValue(undefined);

    await lastValueFrom(interceptor.intercept(buildContext(request), { handle: () => of('ok') } as CallHandler));

    expect(createLog).not.toHaveBeenCalled();
  });

  it('records a success with redacted body and a masked actor', async () => {
    getMetadata.mockReturnValue({ action: 'User login', module: 'authentication' });

    await lastValueFrom(interceptor.intercept(buildContext(request), { handle: () => of('ok') } as CallHandler));

    const log = createLog.mock.calls[0][0];
    expect(log.status).toBe('success');
    expect(log.statusCode).toBe(201);
    expect(log.actor).toBe('us***@example.com');
    expect(log.body).not.toContain('secret');
  });

  it('records a failure and re-throws the original error', async () => {
    getMetadata.mockReturnValue({ action: 'User login', module: 'authentication' });
    const error = new UnauthorizedException('nope');

    await expect(
      lastValueFrom(
        interceptor.intercept(buildContext(request), { handle: () => throwError(() => error) } as CallHandler)
      )
    ).rejects.toBe(error);

    const log = createLog.mock.calls[0][0];
    expect(log.status).toBe('failure');
    expect(log.statusCode).toBe(401);
  });

  it('takes the user id from the request context when the route has no authenticated user, and leaves the actor empty', async () => {
    getMetadata.mockReturnValue({ action: 'Verify MFA', module: 'mfa' });
    const context = { requestId: 'r', method: 'POST', url: '/x', locale: 'en', startTime: process.hrtime() };

    await runWithRequestContext(context as never, async () => {
      // The handler resolved the challenge and set the user, as AuthenticationService.verifyMfa does.
      await lastValueFrom(
        interceptor.intercept(buildContext(request), {
          handle: () => {
            setRequestUser(42);
            return of('ok');
          },
        } as CallHandler)
      );
    });

    const log = createLog.mock.calls[0][0];
    expect(log.userId).toBe(42);
    expect(log.actor).toBeNull();
  });

  it('keeps the masked actor and no user id when neither the request nor the context has a user', async () => {
    getMetadata.mockReturnValue({ action: 'User login', module: 'authentication' });

    await lastValueFrom(interceptor.intercept(buildContext(request), { handle: () => of('ok') } as CallHandler));

    const log = createLog.mock.calls[0][0];
    expect(log.userId).toBeNull();
    expect(log.actor).toBe('us***@example.com');
  });

  it('prefers the authenticated user of the request over the context', async () => {
    getMetadata.mockReturnValue({ action: 'Change', module: 'user' });

    await lastValueFrom(
      interceptor.intercept(buildContext({ ...request, user: { id: 7 } }), { handle: () => of('ok') } as CallHandler)
    );

    const log = createLog.mock.calls[0][0];
    expect(log.userId).toBe(7);
    expect(log.actor).toBeNull();
  });
});
