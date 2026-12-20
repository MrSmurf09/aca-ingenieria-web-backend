// libraries
import type { Mock } from 'vitest';
import type { Request, Response } from 'express';

// middleware
import { DocumentationSessionMiddleware } from './documentation.middleware';

interface FakeSession {
  authenticated?: boolean;
  expireAt?: number;
  regenerate: Mock;
}

describe('DocumentationSessionMiddleware', () => {
  const middleware = new DocumentationSessionMiddleware();
  const originalEnv = { ...process.env };

  const buildResponse = () => {
    const res = { status: vi.fn(), send: vi.fn(), redirect: vi.fn() };
    res.status.mockReturnValue(res);
    return res;
  };

  const buildRequest = (body: unknown, session: Partial<FakeSession> = {}) => {
    const fake: FakeSession = {
      regenerate: vi.fn((callback: (error?: unknown) => void) => callback()),
      ...session,
    };
    const req = { method: 'POST', originalUrl: '/api/v1/documentation', body, session: fake };
    return { req, fake };
  };

  const run = (req: unknown, res: ReturnType<typeof buildResponse>, next = vi.fn()) => {
    middleware.use(req as Request, res as unknown as Response, next);
    return next;
  };

  beforeEach(() => {
    process.env.SWAGGER_USER = 'admin';
    process.env.SWAGGER_PASSWORD = 'secret';
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('does not log in with an empty body when the credentials are not configured', () => {
    delete process.env.SWAGGER_USER;
    delete process.env.SWAGGER_PASSWORD;
    const { req, fake } = buildRequest({});
    const res = buildResponse();

    run(req, res);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(fake.authenticated).toBeUndefined();
    expect(fake.regenerate).not.toHaveBeenCalled();
  });

  it.each([{}, { username: 'admin' }, { username: 'admin', password: 'wrong' }, { username: '', password: '' }])(
    'rejects invalid credentials %j',
    (body) => {
      const { req, fake } = buildRequest(body);
      const res = buildResponse();

      run(req, res);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(fake.authenticated).toBeUndefined();
    }
  );

  it('rejects non-string values', () => {
    const { req } = buildRequest({ username: ['admin'], password: { secret: true } });
    const res = buildResponse();

    run(req, res);

    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('logs in with the right credentials using a regenerated session', () => {
    const { req, fake } = buildRequest({ username: 'admin', password: 'secret' });
    const res = buildResponse();

    run(req, res);

    expect(fake.regenerate).toHaveBeenCalledTimes(1);
    expect(fake.authenticated).toBe(true);
    expect(fake.expireAt).toBeGreaterThan(Date.now());
    expect(res.redirect).toHaveBeenCalledWith('/api/v1/documentation');
  });

  it('lets an authenticated session through', () => {
    const { req } = buildRequest({}, { authenticated: true, expireAt: Date.now() + 1000 });
    const res = buildResponse();

    const next = run(req, res);

    expect(next).toHaveBeenCalledTimes(1);
  });
});
