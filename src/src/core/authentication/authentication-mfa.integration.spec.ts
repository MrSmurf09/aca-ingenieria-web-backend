// libraries
import { createHash } from 'crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import Redis from 'ioredis';

// testing
import { TEST_PASSWORD, TestEmail, createTestApp, insertUser, resetDatabase } from '../../testing/create-test-app';
import { EnrolledMfa, enrollMfa, freshTotpCode } from '../../testing/mfa';
import { getTestRedisUrl } from '../../testing/test-redis';

// constant
import * as ENDPOINTS from './constants/authentication.endpoints.json';
import * as CONSTANTS_AUDIT_MFA from '../mfa/constants/mfa.audit.json';
import { MFA_CHALLENGE_PREFIX } from '../../common/constants/global/mfa.constants';

const base64 = (value: string) => Buffer.from(value).toString('base64');
const url = (route: string) => `/api/v1/${ENDPOINTS.CONTROLLER_PATH}/${route}`;

interface Challenge {
  mfaRequired: true;
  challengeToken: string;
  expiresInSeconds: number;
}
interface Session {
  user: { id: number; email: string };
  token: string;
  refreshToken: string;
  mustChangePassword: boolean;
}

const isChallenge = (body: unknown): body is Challenge =>
  typeof body === 'object' && body !== null && (body as Challenge).mfaRequired === true;

describe('Authentication with two-step verification (integration)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let sentEmails: TestEmail[];
  let resetRateLimits: () => void;
  let user: { id: number; email: string };
  let mfa: EnrolledMfa;

  const server = () => app.getHttpServer() as App;

  const loginRequest = (email = user.email, password = TEST_PASSWORD) =>
    request(server()).post(url(ENDPOINTS.LOGIN)).set('credential-auth', base64(password)).send({ email });

  const challengeByPassword = async (): Promise<Challenge> => {
    const response = await loginRequest().expect(201);
    if (!isChallenge(response.body)) throw new Error('Expected a challenge.');
    return response.body;
  };

  const challengeByEmailCode = async (): Promise<Challenge> => {
    const validation = await request(server())
      .post(url(ENDPOINTS.VALIDATE_EMAIL))
      .send({ email: user.email })
      .expect(201);
    const { credential } = validation.body as { credential: string };
    await vi.waitFor(() => expect(sentEmails.length).toBeGreaterThan(0));
    const { code } = JSON.parse(sentEmails[sentEmails.length - 1].html) as { code: string };
    const response = await request(server())
      .post(url(ENDPOINTS.VERIFICATION_CODE))
      .set('credential-identifier', credential)
      .send({ code })
      .expect(201);
    if (!isChallenge(response.body)) throw new Error('Expected a challenge.');
    return response.body;
  };

  const verifyRequest = (challengeToken: string, code: string) =>
    request(server()).post(url(ENDPOINTS.MFA)).send({ challengeToken, code });

  const failedAttempts = async () =>
    (
      await dataSource.query<{ failedLoginAttempts: number }[]>(
        'SELECT "failedLoginAttempts" FROM "users" WHERE id = $1',
        [user.id]
      )
    )[0].failedLoginAttempts;

  const amrOf = (token: string) =>
    (JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()) as { amr: string }).amr;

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
    user = await insertUser(dataSource);
    mfa = await enrollMfa(app, user.id);
    process.env.MFA_ENABLED = 'true';
  });

  afterEach(() => {
    delete process.env.MFA_ENABLED;
  });

  describe('with MFA_ENABLED off (AC2)', () => {
    it('logs an enrolled account in with the password alone, exactly as before', async () => {
      delete process.env.MFA_ENABLED;

      const response = await loginRequest().expect(201);

      const session = response.body as Session;
      expect(session.token.split('.')).toHaveLength(3);
      expect(session.refreshToken).toBeDefined();
      expect((response.body as Record<string, unknown>).mfaRequired).toBeUndefined();
    });

    it('does not accept a challenge: nothing was ever issued', async () => {
      delete process.env.MFA_ENABLED;

      await verifyRequest('a'.repeat(43), '123456').expect(401);
    });
  });

  describe('login with MFA_ENABLED on (AC3)', () => {
    it('answers a challenge and no session: no token, no refresh token, no user', async () => {
      const response = await loginRequest().expect(201);

      const body = response.body as Challenge;
      expect(Object.keys(body).sort()).toEqual(['challengeToken', 'expiresInSeconds', 'mfaRequired']);
      expect(body.mfaRequired).toBe(true);
      expect(body.expiresInSeconds).toBe(300);
      expect(body.challengeToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(await dataSource.query('SELECT 1 FROM "refresh_token"')).toHaveLength(0);
    });

    it('gives the token pair for a valid TOTP code, and the session works', async () => {
      const { challengeToken } = await challengeByPassword();

      const response = await verifyRequest(challengeToken, await freshTotpCode(dataSource, user.id, mfa.secret)).expect(
        201
      );

      const session = response.body as Session;
      expect(session.user.email).toBe(user.email);
      expect(session.user).not.toHaveProperty('password');
      expect(amrOf(session.token)).toBe('pwd');
      expect(session.refreshToken.length).toBeGreaterThanOrEqual(43);
      await request(server())
        .get(url(ENDPOINTS.VALIDATE_SESSION))
        .set('Authorization', `Bearer ${session.token}`)
        .expect(200);
    });

    it('accepts a recovery code once', async () => {
      const first = await challengeByPassword();
      await verifyRequest(first.challengeToken, mfa.recoveryCodes[0]).expect(201);
      const second = await challengeByPassword();

      const reuse = await verifyRequest(second.challengeToken, mfa.recoveryCodes[0]).expect(201);

      expect(reuse.text).toBe('false');
    });

    it('lets an account that is not enrolled in with the password alone', async () => {
      const other = await insertUser(dataSource, { email: 'grace@example.com' });

      const response = await loginRequest(other.email).expect(201);

      expect((response.body as Session).token).toBeDefined();
    });

    it('answers false for a wrong password without a challenge', async () => {
      const response = await loginRequest(user.email, 'wrong-password').expect(201);

      expect(response.text).toBe('false');
      expect(await failedAttempts()).toBe(1);
    });

    it('does not reset the lockout counter until the second factor is proven', async () => {
      await dataSource.query('UPDATE "users" SET "failedLoginAttempts" = 3 WHERE id = $1', [user.id]);
      const { challengeToken } = await challengeByPassword();
      expect(await failedAttempts()).toBe(3);

      await verifyRequest(challengeToken, await freshTotpCode(dataSource, user.id, mfa.secret)).expect(201);

      expect(await failedAttempts()).toBe(0);
    });
  });

  describe('verification code with MFA_ENABLED on', () => {
    it('is gated too: the emailed code alone is not a session', async () => {
      const response = await challengeByEmailCode();

      expect(response.expiresInSeconds).toBe(300);
      expect(await dataSource.query('SELECT 1 FROM "refresh_token"')).toHaveLength(0);
    });

    it('keeps the otp method, so an enrolled user can still recover a password (code, second factor, recover)', async () => {
      const { challengeToken } = await challengeByEmailCode();
      const response = await verifyRequest(challengeToken, await freshTotpCode(dataSource, user.id, mfa.secret)).expect(
        201
      );
      const { token } = response.body as Session;
      expect(amrOf(token)).toBe('otp');

      await request(server())
        .post(url(ENDPOINTS.RECOVER_PASSWORD))
        .set('Authorization', `Bearer ${token}`)
        .set('credential-auth', base64('New-Password-2*'))
        .expect(201);

      await loginRequest(user.email, 'New-Password-2*').expect(201);
    });
  });

  describe('wrong second factor', () => {
    it('answers 201 false and counts toward the lockout', async () => {
      const { challengeToken } = await challengeByPassword();

      const response = await verifyRequest(challengeToken, '000000').expect(201);

      expect(response.text).toBe('false');
      expect(await failedAttempts()).toBe(1);
    });

    it('kills the challenge at the fifth wrong code and locks the account', async () => {
      const { challengeToken } = await challengeByPassword();
      for (let attempt = 0; attempt < 5; attempt++) {
        await verifyRequest(challengeToken, '000000').expect(201);
      }

      const sixth = await verifyRequest(challengeToken, '000000');
      expect(sixth.status).toBe(401);
      expect((sixth.body as { errorCode: string }).errorCode).toBe('AUTH-005');
      const login = await loginRequest();
      expect(login.status).toBe(429);
    });

    it('evaluates at most five codes when many requests hold one challenge at once', async () => {
      const { challengeToken } = await challengeByPassword();

      const responses = await Promise.all(Array.from({ length: 20 }, () => verifyRequest(challengeToken, '000000')));

      const evaluated = responses.filter((response) => response.status === 201);
      expect(evaluated.length).toBeLessThanOrEqual(5);
      for (const response of responses.filter((item) => item.status !== 201)) {
        expect([401, 429]).toContain(response.status);
        if (response.status === 401) expect(response.body).toMatchObject({ errorCode: 'AUTH-005' });
      }
      expect(evaluated.length).toBeGreaterThan(0);
      const client = new Redis(getTestRedisUrl());
      try {
        const key = `${MFA_CHALLENGE_PREFIX}${createHash('sha256').update(challengeToken).digest('hex')}`;
        expect(await client.exists(key)).toBe(0);
      } finally {
        await client.quit();
      }
    });

    it('still accepts the right code after four wrong ones', async () => {
      const { challengeToken } = await challengeByPassword();
      for (let attempt = 0; attempt < 4; attempt++) await verifyRequest(challengeToken, '000000').expect(201);

      await verifyRequest(challengeToken, await freshTotpCode(dataSource, user.id, mfa.secret)).expect(201);
    });

    it('refuses a locked account before looking at the code', async () => {
      const { challengeToken } = await challengeByPassword();
      await dataSource.query(`UPDATE "users" SET "lockedUntil" = now() + interval '10 minutes' WHERE id = $1`, [
        user.id,
      ]);

      const response = await verifyRequest(challengeToken, await freshTotpCode(dataSource, user.id, mfa.secret));

      expect(response.status).toBe(429);
      expect(await dataSource.query('SELECT 1 FROM "refresh_token"')).toHaveLength(0);
    });
  });

  describe('the challenge', () => {
    it('is single use', async () => {
      const { challengeToken } = await challengeByPassword();
      await verifyRequest(challengeToken, await freshTotpCode(dataSource, user.id, mfa.secret)).expect(201);

      const reuse = await verifyRequest(challengeToken, mfa.recoveryCodes[0]);

      expect(reuse.status).toBe(401);
    });

    it('answers 401 AUTH-005 for an unknown challenge, in the language asked', async () => {
      const english = await verifyRequest('z'.repeat(43), '123456');
      const translated = await verifyRequest('z'.repeat(43), '123456').set('Accept-Language', 'es');

      expect(english.status).toBe(401);
      expect(english.body).toMatchObject({ errorCode: 'AUTH-005' });
      expect((translated.body as { message: string }).message).not.toBe((english.body as { message: string }).message);
    });

    it('answers 401 once it expired', async () => {
      const { challengeToken } = await challengeByPassword();
      const client = new Redis(getTestRedisUrl());
      try {
        for (const challengeKey of await client.keys(`${MFA_CHALLENGE_PREFIX}*`)) await client.pexpire(challengeKey, 1);
      } finally {
        await client.quit();
      }
      await new Promise((resolve) => setTimeout(resolve, 20));

      const response = await verifyRequest(challengeToken, mfa.recoveryCodes[0]);

      expect(response.status).toBe(401);
    });

    it('is not accepted as an access token', async () => {
      const { challengeToken } = await challengeByPassword();

      await request(server())
        .get(url(ENDPOINTS.VALIDATE_SESSION))
        .set('Authorization', `Bearer ${challengeToken}`)
        .expect(401);
    });

    it('is refused for an account deactivated in the meantime', async () => {
      const { challengeToken } = await challengeByPassword();
      await dataSource.query('UPDATE "users" SET "isState" = false WHERE id = $1', [user.id]);

      const response = await verifyRequest(challengeToken, mfa.recoveryCodes[0]);

      expect(response.status).toBe(401);
    });

    it('validates the body: a missing code or a short token is a 400', async () => {
      await request(server())
        .post(url(ENDPOINTS.MFA))
        .send({ challengeToken: 'z'.repeat(43) })
        .expect(400);
      await request(server()).post(url(ENDPOINTS.MFA)).send({ challengeToken: 'short', code: '123456' }).expect(400);
    });
  });

  describe('audit actor of POST /authentication/mfa (finding 7)', () => {
    interface AuditRow {
      userId: number | null;
      actor: string | null;
      status: string;
      body: string | null;
      url: string | null;
    }
    // The audit write is fire-and-forget and rows of earlier tests may land late: pick the row by the request id.
    const auditRow = async (response: request.Response): Promise<AuditRow> => {
      const requestId = response.headers['x-request-id'];
      let found: AuditRow[] = [];
      await vi.waitFor(async () => {
        found = await dataSource.query<AuditRow[]>(
          'SELECT "userId", "actor", "status", "body", "url" FROM "log" WHERE action = $1 AND "requestId" = $2',
          [CONSTANTS_AUDIT_MFA.MFA_VERIFY, requestId]
        );
        expect(found).toHaveLength(1);
      });
      return found[0];
    };

    it('carries the user id of the challenge for a right code, no actor, and never the code or the token', async () => {
      const { challengeToken } = await challengeByPassword();
      const code = await freshTotpCode(dataSource, user.id, mfa.secret);

      const row = await auditRow(await verifyRequest(challengeToken, code).expect(201));

      expect(row).toMatchObject({ userId: user.id, actor: null, status: 'success' });
      const stored = JSON.stringify(row);
      expect(stored).not.toContain(code);
      expect(stored).not.toContain(challengeToken);
    });

    it('carries the user id of the challenge for a wrong code too', async () => {
      const { challengeToken } = await challengeByPassword();

      const response = await verifyRequest(challengeToken, '000000').expect(201);
      const row = await auditRow(response);

      expect(response.text).toBe('false');
      expect(row.userId).toBe(user.id);
      expect(row.actor).toBeNull();
      expect(JSON.stringify(row)).not.toContain(challengeToken);
    });

    it('gives no user id for an unknown challenge, and a user id in the body is never used', async () => {
      const unknown = await auditRow(await verifyRequest('a'.repeat(43), '123456').expect(401));
      const forged = await auditRow(
        await request(server())
          .post(url(ENDPOINTS.MFA))
          .send({ challengeToken: 'b'.repeat(43), code: '123456', userId: user.id })
      );

      expect(unknown).toMatchObject({ userId: null, actor: null });
      expect(forged).toMatchObject({ userId: null, actor: null });
    });
  });

  describe('rate limiting (AC5)', () => {
    it('limits the route per challenge and IP: the account throttler sees the challenge', async () => {
      const { challengeToken } = await challengeByPassword();
      // THROTTLE.AUTH allows 10 attempts per minute for one IP + account/challenge; the challenge dies at 5 wrong
      // codes, so the proof is that the later calls are answered 401 by the challenge and not answered without limit.
      const statuses: number[] = [];
      for (let attempt = 0; attempt < 12; attempt++) {
        statuses.push((await verifyRequest(challengeToken, '000000')).status);
      }

      expect(statuses.slice(0, 5)).toEqual([201, 201, 201, 201, 201]);
      expect(statuses.slice(5)).not.toContain(201);
      expect(statuses).toContain(429);
    });
  });
});
