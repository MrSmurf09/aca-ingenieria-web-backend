// libraries
import request from 'supertest';
import type { App } from 'supertest/types';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';

// testing
import { TEST_PASSWORD, TestEmail, createTestApp, insertUser, resetDatabase } from '../../testing/create-test-app';

// constant
import * as ENDPOINTS from './constants/authentication.endpoints.json';

const base64 = (value: string) => Buffer.from(value).toString('base64');
const url = (route: string) => `/api/v1/${ENDPOINTS.CONTROLLER_PATH}/${route}`;

interface Session {
  user: { id: number; email: string; password?: string };
  token: string;
  refreshToken: string;
}

// A recovery ticket: 32 random bytes in base64url.
const TICKET_PATTERN = /^[A-Za-z0-9_-]{43}$/;

describe('Authentication (integration)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let sentEmails: TestEmail[];
  let resetRateLimits: () => void;

  const server = () => app.getHttpServer() as App;

  const loginWithPassword = async (email: string, password = TEST_PASSWORD): Promise<Session> => {
    const response = await request(server())
      .post(url(ENDPOINTS.LOGIN))
      .set('credential-auth', base64(password))
      .send({ email })
      .expect(201);
    return response.body as Session;
  };

  // Asks for a verification code, reads it from the email the app tried to send and exchanges it for a session.
  const loginWithCode = async (email: string): Promise<Session> => {
    const validation = await request(server()).post(url(ENDPOINTS.VALIDATE_EMAIL)).send({ email }).expect(201);
    const { credential } = validation.body as { credential: string };
    await vi.waitFor(() => expect(sentEmails.length).toBeGreaterThan(0));
    const { code } = JSON.parse(sentEmails[sentEmails.length - 1].html) as { code: string };

    const response = await request(server())
      .post(url(ENDPOINTS.VERIFICATION_CODE))
      .set('credential-identifier', credential)
      .send({ code })
      .expect(201);
    return response.body as Session;
  };

  beforeAll(async () => {
    ({ app, dataSource, sentEmails, resetRateLimits } = await createTestApp());
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
    sentEmails.length = 0;
    resetRateLimits();
  });

  describe('login with password', () => {
    it('returns the user without sensitive data, an access token and a refresh token', async () => {
      const { email } = await insertUser(dataSource);

      const session = await loginWithPassword(email);

      expect(session.user.email).toBe(email);
      expect(session.user.password).toBeUndefined();
      expect(session.token.split('.')).toHaveLength(3);
      expect(session.refreshToken.length).toBeGreaterThanOrEqual(43);
    });

    it('answers false for a wrong password and for an unknown email without telling them apart', async () => {
      const { email } = await insertUser(dataSource);

      const wrongPassword = await request(server())
        .post(url(ENDPOINTS.LOGIN))
        .set('credential-auth', base64('another-password'))
        .send({ email })
        .expect(201);
      const unknownEmail = await request(server())
        .post(url(ENDPOINTS.LOGIN))
        .set('credential-auth', base64(TEST_PASSWORD))
        .send({ email: 'nobody@example.com' })
        .expect(201);

      expect(wrongPassword.text).toBe('false');
      expect(unknownEmail.text).toBe('false');
    });

    it('answers false for a soft-deleted account, like a wrong password (AC7)', async () => {
      const { id, email } = await insertUser(dataSource);
      await dataSource.query('UPDATE "users" SET "deletedAt" = now() WHERE id = $1', [id]);

      const response = await request(server())
        .post(url(ENDPOINTS.LOGIN))
        .set('credential-auth', base64(TEST_PASSWORD))
        .send({ email })
        .expect(201);

      expect(response.text).toBe('false');
    });

    describe('a disabled account (isState = false)', () => {
      const countRefreshTokens = async (userId: number) => {
        const [row] = await dataSource.query<{ total: string }[]>(
          'SELECT count(*) AS total FROM "refresh_token" WHERE "userId" = $1',
          [userId]
        );
        return Number(row.total);
      };

      it('answers false to a right password, like a wrong one, and issues no refresh token', async () => {
        const { id, email } = await insertUser(dataSource, { isState: false });

        const response = await request(server())
          .post(url(ENDPOINTS.LOGIN))
          .set('credential-auth', base64(TEST_PASSWORD))
          .send({ email })
          .expect(201);

        expect(response.text).toBe('false');
        expect(await countRefreshTokens(id)).toBe(0);
      });

      it('gets no verification code by email and the answer is the one of an unknown email', async () => {
        const { email } = await insertUser(dataSource, { isState: false });

        const response = await request(server()).post(url(ENDPOINTS.VALIDATE_EMAIL)).send({ email }).expect(201);

        expect(Object.keys(response.body as object)).toEqual(['credential']);
        expect((response.body as { credential: string }).credential).toMatch(TICKET_PATTERN);
        await new Promise((resolve) => setTimeout(resolve, 300));
        expect(sentEmails).toHaveLength(0);
      });

      it('cannot exchange a code issued before the account was disabled for a session', async () => {
        const { id, email } = await insertUser(dataSource);
        const validation = await request(server()).post(url(ENDPOINTS.VALIDATE_EMAIL)).send({ email }).expect(201);
        const { credential } = validation.body as { credential: string };
        await vi.waitFor(() => expect(sentEmails.length).toBeGreaterThan(0));
        const { code } = JSON.parse(sentEmails[sentEmails.length - 1].html) as { code: string };
        await dataSource.query('UPDATE "users" SET "isState" = false WHERE id = $1', [id]);

        const response = await request(server())
          .post(url(ENDPOINTS.VERIFICATION_CODE))
          .set('credential-identifier', credential)
          .send({ code })
          .expect(201);

        expect(response.text).toBe('false');
        expect(await countRefreshTokens(id)).toBe(0);
      });
    });

    it('counts the failed attempt in the user row', async () => {
      const { id, email } = await insertUser(dataSource);

      await request(server()).post(url(ENDPOINTS.LOGIN)).set('credential-auth', base64('wrong')).send({ email });

      const [row] = await dataSource.query<{ failedLoginAttempts: number }[]>(
        'SELECT "failedLoginAttempts" FROM "users" WHERE id = $1',
        [id]
      );
      expect(row.failedLoginAttempts).toBe(1);
    });

    it('rejects a request without the credential header with a 400', async () => {
      const { email } = await insertUser(dataSource);

      await request(server()).post(url(ENDPOINTS.LOGIN)).send({ email }).expect(400);
    });
  });

  describe('rate limiting', () => {
    it('answers 429 with the lockout wait after too many wrong passwords against the same account', async () => {
      const { email } = await insertUser(dataSource);
      const attempt = () =>
        request(server()).post(url(ENDPOINTS.LOGIN)).set('credential-auth', base64('wrong')).send({ email });

      // The lockout (5 failures) comes before THROTTLE.AUTH's 10 attempts per minute, so the wait is the lockout's.
      for (let i = 0; i < 5; i++) await attempt().expect(201);
      const blocked = await attempt();

      expect(blocked.status).toBe(429);
      expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(60);
    });
  });

  describe('login with verification code', () => {
    it('completes validate-email -> email -> verification-code', async () => {
      const { email } = await insertUser(dataSource);

      const session = await loginWithCode(email);

      expect(sentEmails).toHaveLength(1);
      expect(sentEmails[0].to).toBe(email);
      expect(session.user.email).toBe(email);
      expect(session.token).toBeTruthy();
    });

    it('does not send an email for an unknown address', async () => {
      const response = await request(server())
        .post(url(ENDPOINTS.VALIDATE_EMAIL))
        .send({ email: 'nobody@example.com' })
        .expect(201);

      expect(Object.keys(response.body as object)).toEqual(['credential']);
      expect((response.body as { credential: string }).credential).toMatch(TICKET_PATTERN);
      await new Promise((resolve) => setImmediate(resolve));
      expect(sentEmails).toHaveLength(0);
    });

    it('answers an existing and an unknown email with the same shape and no id (no account enumeration)', async () => {
      const { id, email } = await insertUser(dataSource);

      const known = await request(server()).post(url(ENDPOINTS.VALIDATE_EMAIL)).send({ email }).expect(201);
      const unknown = await request(server())
        .post(url(ENDPOINTS.VALIDATE_EMAIL))
        .send({ email: 'nobody@example.com' })
        .expect(201);

      for (const response of [known, unknown]) {
        expect(Object.keys(response.body as object)).toEqual(['credential']);
        expect((response.body as { credential: string }).credential).toMatch(TICKET_PATTERN);
      }
      const { credential } = known.body as { credential: string };
      expect(Buffer.from(credential, 'base64').toString()).not.toBe(String(id));
    });

    it('answers false when a code is checked with the ticket of an unknown email', async () => {
      const unknown = await request(server())
        .post(url(ENDPOINTS.VALIDATE_EMAIL))
        .send({ email: 'nobody@example.com' })
        .expect(201);
      const { credential } = unknown.body as { credential: string };

      const response = await request(server())
        .post(url(ENDPOINTS.VERIFICATION_CODE))
        .set('credential-identifier', credential)
        .send({ code: '123456' })
        .expect(201);

      expect(response.text).toBe('false');
    });

    it('spends one budget of wrong codes per account across new tickets', async () => {
      const { email } = await insertUser(dataSource);
      const askTicket = async () => {
        const validation = await request(server()).post(url(ENDPOINTS.VALIDATE_EMAIL)).send({ email }).expect(201);
        return (validation.body as { credential: string }).credential;
      };
      const exchange = (credential: string, code: string) =>
        request(server())
          .post(url(ENDPOINTS.VERIFICATION_CODE))
          .set('credential-identifier', credential)
          .send({ code });

      // Two tickets, five wrong codes each: ten wrong codes in the window.
      for (let ticket = 0; ticket < 2; ticket += 1) {
        const credential = await askTicket();
        await vi.waitFor(() => expect(sentEmails).toHaveLength(ticket + 1));
        for (let attempt = 0; attempt < 5; attempt += 1) await exchange(credential, '000000').expect(201);
      }
      // A third, fresh ticket with the right code is refused: the account spent its budget.
      const fresh = await askTicket();
      await vi.waitFor(() => expect(sentEmails).toHaveLength(3));
      const { code } = JSON.parse(sentEmails[2].html) as { code: string };

      const refused = await exchange(fresh, code).expect(201);

      expect(refused.text).toBe('false');
    });

    it('kills the ticket after five wrong codes, even for the right code', async () => {
      const { email } = await insertUser(dataSource);
      const validation = await request(server()).post(url(ENDPOINTS.VALIDATE_EMAIL)).send({ email }).expect(201);
      const { credential } = validation.body as { credential: string };
      await vi.waitFor(() => expect(sentEmails).toHaveLength(1));
      const { code } = JSON.parse(sentEmails[0].html) as { code: string };
      const wrong = code === '000000' ? '111111' : '000000';
      const exchange = (attempt: string) =>
        request(server())
          .post(url(ENDPOINTS.VERIFICATION_CODE))
          .set('credential-identifier', credential)
          .send({ code: attempt });

      for (let attempt = 0; attempt < 5; attempt += 1) {
        expect((await exchange(wrong).expect(201)).text).toBe('false');
      }
      const lateRightCode = await exchange(code).expect(201);

      expect(lateRightCode.text).toBe('false');
    });

    it('answers false for a wrong code and keeps the right one valid', async () => {
      const { email } = await insertUser(dataSource);
      const validation = await request(server()).post(url(ENDPOINTS.VALIDATE_EMAIL)).send({ email }).expect(201);
      const { credential } = validation.body as { credential: string };
      await vi.waitFor(() => expect(sentEmails).toHaveLength(1));
      const { code } = JSON.parse(sentEmails[0].html) as { code: string };
      const wrong = code === '000000' ? '111111' : '000000';

      const rejected = await request(server())
        .post(url(ENDPOINTS.VERIFICATION_CODE))
        .set('credential-identifier', credential)
        .send({ code: wrong })
        .expect(201);
      const accepted = await request(server())
        .post(url(ENDPOINTS.VERIFICATION_CODE))
        .set('credential-identifier', credential)
        .send({ code })
        .expect(201);

      expect(rejected.text).toBe('false');
      expect((accepted.body as Session).token).toBeTruthy();
    });

    it('a code works only once', async () => {
      const { email } = await insertUser(dataSource);
      const validation = await request(server()).post(url(ENDPOINTS.VALIDATE_EMAIL)).send({ email }).expect(201);
      const { credential } = validation.body as { credential: string };
      await vi.waitFor(() => expect(sentEmails).toHaveLength(1));
      const { code } = JSON.parse(sentEmails[0].html) as { code: string };
      const exchange = () =>
        request(server())
          .post(url(ENDPOINTS.VERIFICATION_CODE))
          .set('credential-identifier', credential)
          .send({ code });

      await exchange().expect(201);
      const second = await exchange().expect(201);

      expect(second.text).toBe('false');
    });
  });

  describe('refresh token rotation', () => {
    it('rotates the refresh token and the old one stops working', async () => {
      const { email } = await insertUser(dataSource);
      const session = await loginWithPassword(email);

      const rotated = await request(server())
        .post(url(ENDPOINTS.REFRESH))
        .send({ refreshToken: session.refreshToken })
        .expect(201);
      const next = rotated.body as { token: string; refreshToken: string };
      const replay = await request(server()).post(url(ENDPOINTS.REFRESH)).send({ refreshToken: session.refreshToken });

      expect(next.refreshToken).not.toBe(session.refreshToken);
      expect(replay.status).toBe(401);
    });

    it('refuses to refresh the session of a soft-deleted account (AC7)', async () => {
      const { id, email } = await insertUser(dataSource);
      const session = await loginWithPassword(email);
      await dataSource.query('UPDATE "users" SET "deletedAt" = now() WHERE id = $1', [id]);

      await request(server()).post(url(ENDPOINTS.REFRESH)).send({ refreshToken: session.refreshToken }).expect(401);
    });

    it('revokes the whole family when a used token is replayed', async () => {
      const { email } = await insertUser(dataSource);
      const session = await loginWithPassword(email);
      const rotated = await request(server())
        .post(url(ENDPOINTS.REFRESH))
        .send({ refreshToken: session.refreshToken })
        .expect(201);
      const { refreshToken: latest } = rotated.body as { refreshToken: string };

      await request(server()).post(url(ENDPOINTS.REFRESH)).send({ refreshToken: session.refreshToken }).expect(401);
      const afterReuse = await request(server()).post(url(ENDPOINTS.REFRESH)).send({ refreshToken: latest });

      expect(afterReuse.status).toBe(401);
    });

    it('answers a generic 401 with the catalog code for an unknown token', async () => {
      const response = await request(server())
        .post(url(ENDPOINTS.REFRESH))
        .send({ refreshToken: 'x'.repeat(43) })
        .expect(401);

      expect((response.body as { errorCode: string }).errorCode).toBe('AUTH-002');
    });
  });

  describe('error responses', () => {
    it('answer in the language of Accept-Language and carry the request id', async () => {
      const response = await request(server())
        .post(url(ENDPOINTS.REFRESH))
        .set('Accept-Language', 'es')
        .set('x-request-id', 'test-request-1')
        .send({ refreshToken: 'x'.repeat(43) })
        .expect(401);

      expect(response.body).toMatchObject({
        statusCode: 401,
        errorCode: 'AUTH-002',
        message: 'El token de actualización es inválido o ha expirado.',
        requestId: 'test-request-1',
      });
      expect(response.headers['x-request-id']).toBe('test-request-1');
    });

    it('list the validation problems of a malformed body', async () => {
      const response = await request(server())
        .post(url(ENDPOINTS.VALIDATE_EMAIL))
        .send({ email: 'not-an-email' })
        .expect(400);

      // Per-field details (see common/validation); `message` is the catalog text, not a list of strings.
      expect(response.body).toMatchObject({
        errorCode: 'VALIDATION-001',
        details: [expect.objectContaining({ field: 'email', constraint: 'isEmail' })],
      });
    });
  });

  describe('logout', () => {
    it('needs an access token', async () => {
      await request(server())
        .post(url(ENDPOINTS.LOGOUT))
        .send({ refreshToken: 'x'.repeat(43) })
        .expect(401);
    });

    it('revokes the refresh token of the session', async () => {
      const { email } = await insertUser(dataSource);
      const session = await loginWithPassword(email);

      await request(server())
        .post(url(ENDPOINTS.LOGOUT))
        .set('Authorization', `Bearer ${session.token}`)
        .send({ refreshToken: session.refreshToken })
        .expect(201);
      const refresh = await request(server()).post(url(ENDPOINTS.REFRESH)).send({ refreshToken: session.refreshToken });

      expect(refresh.status).toBe(401);
    });

    it('does not revoke the refresh token of another user', async () => {
      const first = await insertUser(dataSource, { email: 'first@example.com' });
      const second = await insertUser(dataSource, { email: 'second@example.com' });
      const firstSession = await loginWithPassword(first.email);
      const secondSession = await loginWithPassword(second.email);

      await request(server())
        .post(url(ENDPOINTS.LOGOUT))
        .set('Authorization', `Bearer ${secondSession.token}`)
        .send({ refreshToken: firstSession.refreshToken })
        .expect(201);

      await request(server())
        .post(url(ENDPOINTS.REFRESH))
        .send({ refreshToken: firstSession.refreshToken })
        .expect(201);
    });
  });

  describe('protected routes', () => {
    it('reject an inactive user even with a valid token', async () => {
      const { id, email } = await insertUser(dataSource);
      const session = await loginWithPassword(email);
      await dataSource.query('UPDATE "users" SET "isState" = false WHERE id = $1', [id]);

      await request(server())
        .post(url(ENDPOINTS.LOGOUT))
        .set('Authorization', `Bearer ${session.token}`)
        .send({ refreshToken: session.refreshToken })
        .expect(401);
    });

    it('reject a soft-deleted user even with a valid token (AC7)', async () => {
      const { id, email } = await insertUser(dataSource);
      const session = await loginWithPassword(email);
      await dataSource.query('UPDATE "users" SET "deletedAt" = now() WHERE id = $1', [id]);

      await request(server())
        .post(url(ENDPOINTS.LOGOUT))
        .set('Authorization', `Bearer ${session.token}`)
        .send({ refreshToken: session.refreshToken })
        .expect(401);
    });

    it('reject a token that is not HS256', async () => {
      const { token } = await (async () => {
        const { email } = await insertUser(dataSource);
        return loginWithPassword(email);
      })();
      const [, payload] = token.split('.');
      const none = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${payload}.`;

      await request(server())
        .post(url(ENDPOINTS.LOGOUT))
        .set('Authorization', `Bearer ${none}`)
        .send({ refreshToken: 'x'.repeat(43) })
        .expect(401);
    });
  });

  describe('change-password', () => {
    it('changes the password, closes every session and accepts only the new password', async () => {
      const { email } = await insertUser(dataSource);
      const session = await loginWithPassword(email);
      const newPassword = 'New-Password-2*';

      const changed = await request(server())
        .post(url(ENDPOINTS.CHANGE_PASSWORD))
        .set('Authorization', `Bearer ${session.token}`)
        .set('credential-before-auth', base64(TEST_PASSWORD))
        .set('credential-auth', base64(newPassword))
        .expect(201);

      expect(changed.text).toBe('true');
      const oldRefresh = await request(server())
        .post(url(ENDPOINTS.REFRESH))
        .send({ refreshToken: session.refreshToken });
      expect(oldRefresh.status).toBe(401);
      const oldPassword = await request(server())
        .post(url(ENDPOINTS.LOGIN))
        .set('credential-auth', base64(TEST_PASSWORD))
        .send({ email });
      expect(oldPassword.text).toBe('false');
      expect((await loginWithPassword(email, newPassword)).token).toBeTruthy();
    });

    it('does not change anything when the current password is wrong', async () => {
      const { email } = await insertUser(dataSource);
      const session = await loginWithPassword(email);

      const response = await request(server())
        .post(url(ENDPOINTS.CHANGE_PASSWORD))
        .set('Authorization', `Bearer ${session.token}`)
        .set('credential-before-auth', base64('not-the-password'))
        .set('credential-auth', base64('New-Password-2*'))
        .expect(201);

      expect(response.text).toBe('false');
      expect((await loginWithPassword(email)).token).toBeTruthy();
    });
  });

  describe('recover-password', () => {
    it('refuses a session proven only with the password', async () => {
      const { email } = await insertUser(dataSource);
      const session = await loginWithPassword(email);

      const response = await request(server())
        .post(url(ENDPOINTS.RECOVER_PASSWORD))
        .set('Authorization', `Bearer ${session.token}`)
        .set('credential-auth', base64('Recovered-Password-3*'))
        .expect(401);

      expect((response.body as { errorCode: string }).errorCode).toBe('AUTH-004');
    });

    it('resets the password after a recent verification code', async () => {
      const { email } = await insertUser(dataSource);
      const session = await loginWithCode(email);
      const recovered = 'Recovered-Password-3*';

      await request(server())
        .post(url(ENDPOINTS.RECOVER_PASSWORD))
        .set('Authorization', `Bearer ${session.token}`)
        .set('credential-auth', base64(recovered))
        .expect(201);

      expect((await loginWithPassword(email, recovered)).token).toBeTruthy();
    });
  });
});
