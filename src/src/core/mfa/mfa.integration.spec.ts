// libraries
import { randomUUID } from 'crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';

// testing
import { TEST_PASSWORD, createTestApp, insertUser, resetDatabase } from '../../testing/create-test-app';
import { totpCode } from '../../testing/totp';
import { freshTotpCode } from '../../testing/mfa';

// constant
import * as MFA_ENDPOINTS from './constants/mfa.endpoints.json';
import * as AUTH_ENDPOINTS from '../authentication/constants/authentication.endpoints.json';

const base64 = (value: string) => Buffer.from(value).toString('base64');
const mfaUrl = (route: string) => `/api/v1/${MFA_ENDPOINTS.CONTROLLER_PATH}/${route}`;
const authUrl = (route: string) => `/api/v1/${AUTH_ENDPOINTS.CONTROLLER_PATH}/${route}`;

interface Session {
  user: { id: number; email: string };
  token: string;
  refreshToken: string;
}
interface Challenge {
  mfaRequired: true;
  challengeToken: string;
}
interface Setup {
  secret: string | null;
  otpauthUri: string | null;
}
interface Codes {
  recoveryCodes: string[] | null;
}

describe('Two-step verification management (integration)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let resetRateLimits: () => void;
  let user: { id: number; email: string };
  let session: Session;

  const server = () => app.getHttpServer() as App;
  const authed = (token = session.token) => ({ Authorization: `Bearer ${token}` });

  const loginRequest = () =>
    request(server())
      .post(authUrl(AUTH_ENDPOINTS.LOGIN))
      .set('credential-auth', base64(TEST_PASSWORD))
      .send({ email: user.email });

  const get = (route: string, token = session.token) => request(server()).get(mfaUrl(route)).set(authed(token));
  const post = (route: string, body: object = {}, token = session.token) =>
    request(server()).post(mfaUrl(route)).set(authed(token)).send(body);
  const withPassword = (req: request.Test, password = TEST_PASSWORD) => req.set('credential-auth', base64(password));

  const setUp = async (): Promise<Setup> => (await withPassword(post(MFA_ENDPOINTS.SETUP)).expect(201)).body as Setup;

  // Goes through the HTTP endpoints exactly as a client would.
  const enroll = async (): Promise<{ secret: string; recoveryCodes: string[] }> => {
    const { secret } = await setUp();
    const confirmed = await post(MFA_ENDPOINTS.CONFIRM, { code: totpCode(secret as string) }).expect(201);
    return { secret: secret as string, recoveryCodes: (confirmed.body as Codes).recoveryCodes as string[] };
  };

  const loginWithSecondFactor = async (code: string): Promise<Session> => {
    const first = await loginRequest().expect(201);
    const { challengeToken } = first.body as Challenge;
    const second = await request(server()).post(authUrl(AUTH_ENDPOINTS.MFA)).send({ challengeToken, code }).expect(201);
    return second.body as Session;
  };

  beforeAll(async () => {
    ({ app, dataSource, resetRateLimits } = await createTestApp());
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
    resetRateLimits();
    user = await insertUser(dataSource);
    process.env.MFA_ENABLED = 'true';
    session = (await loginRequest().expect(201)).body as Session;
  });

  afterEach(() => {
    delete process.env.MFA_ENABLED;
    vi.restoreAllMocks();
  });

  describe('with MFA_ENABLED off', () => {
    it('answers 404 on every route, with or without a token', async () => {
      delete process.env.MFA_ENABLED;

      await get(MFA_ENDPOINTS.STATUS).expect(404);
      await post(MFA_ENDPOINTS.SETUP).expect(404);
      await withPassword(post(MFA_ENDPOINTS.SETUP)).expect(404);
      await post(MFA_ENDPOINTS.CONFIRM, { code: '123456' }).expect(404);
      await post(MFA_ENDPOINTS.DISABLE, { code: '123456' }).expect(404);
      await post(MFA_ENDPOINTS.RECOVERY_CODES, { code: '123456' }).expect(404);
      await request(server()).get(mfaUrl(MFA_ENDPOINTS.STATUS)).expect(404);
    });
  });

  describe('access', () => {
    it('needs a token', async () => {
      await request(server()).get(mfaUrl(MFA_ENDPOINTS.STATUS)).expect(401);
      await request(server()).post(mfaUrl(MFA_ENDPOINTS.SETUP)).expect(401);
    });

    it('refuses an account that still has a temporary password', async () => {
      await dataSource.query('UPDATE "users" SET "mustChangePassword" = true WHERE id = $1', [user.id]);

      await get(MFA_ENDPOINTS.STATUS).expect(403);
      await withPassword(post(MFA_ENDPOINTS.SETUP)).expect(403);
    });

    it('does not take the account from the client: a user id in the body is refused', async () => {
      await post(MFA_ENDPOINTS.CONFIRM, { code: '123456', userId: 999 }).expect(400);
    });
  });

  describe('status', () => {
    it('is off with no recovery codes until enrolled, then on with ten', async () => {
      expect((await get(MFA_ENDPOINTS.STATUS).expect(200)).body).toEqual({ enabled: false, recoveryCodesRemaining: 0 });

      await enroll();

      expect((await get(MFA_ENDPOINTS.STATUS).expect(200)).body).toEqual({ enabled: true, recoveryCodesRemaining: 10 });
    });
  });

  describe('setup', () => {
    it('answers the secret and an otpauth URI with the issuer and the account', async () => {
      process.env.MFA_ISSUER = 'Acme Portal';
      try {
        const { secret, otpauthUri } = await setUp();

        expect(secret).toMatch(/^[A-Z2-7]{32}$/);
        const uri = new URL(otpauthUri as string);
        expect(uri.protocol).toBe('otpauth:');
        expect(uri.searchParams.get('secret')).toBe(secret);
        expect(uri.searchParams.get('issuer')).toBe('Acme Portal');
        expect(decodeURIComponent(uri.pathname)).toContain(user.email);
      } finally {
        delete process.env.MFA_ISSUER;
      }
    });

    it('does not gate the login until it is confirmed, and a new setup replaces the pending one', async () => {
      const first = await setUp();
      const second = await setUp();

      expect(second.secret).not.toBe(first.secret);
      const login = await loginRequest().expect(201);
      expect((login.body as Session).token).toBeDefined();
    });

    it('answers 409 AUTH-006 when the account is already enrolled', async () => {
      await enroll();

      const response = await withPassword(post(MFA_ENDPOINTS.SETUP)).expect(409);

      expect(response.body).toMatchObject({ errorCode: 'AUTH-006' });
    });

    describe('the password (finding 1)', () => {
      const failedAttempts = async () =>
        (
          await dataSource.query<{ failedLoginAttempts: number }[]>(
            'SELECT "failedLoginAttempts" FROM "users" WHERE id = $1',
            [user.id]
          )
        )[0].failedLoginAttempts;
      const mfaRows = async () => (await dataSource.query<unknown[]>('SELECT 1 FROM "user_mfa"')).length;

      it('answers 400 GLOBAL-001 with a token and no password, and creates nothing', async () => {
        const response = await post(MFA_ENDPOINTS.SETUP).expect(400);

        expect(response.body).toMatchObject({ errorCode: 'GLOBAL-001' });
        expect(await mfaRows()).toBe(0);
      });

      it('answers 400 AUTH-008 with a wrong password, creates nothing and registers a failed login', async () => {
        const response = await withPassword(post(MFA_ENDPOINTS.SETUP), 'another-password').expect(400);

        expect(response.body).toMatchObject({ errorCode: 'AUTH-008' });
        expect(await mfaRows()).toBe(0);
        expect(await failedAttempts()).toBe(1);
      });

      it('locks the account after five wrong passwords and then refuses even the right one', async () => {
        for (let attempt = 0; attempt < 5; attempt++) {
          await withPassword(post(MFA_ENDPOINTS.SETUP), 'another-password').expect(400);
        }

        await withPassword(post(MFA_ENDPOINTS.SETUP)).expect(429);
        expect(await mfaRows()).toBe(0);
      });

      it('creates the pending setup with the right password', async () => {
        await withPassword(post(MFA_ENDPOINTS.SETUP)).expect(201);

        expect(await mfaRows()).toBe(1);
      });

      it('checks the password before the 409: an enrolled account answers AUTH-008 to a wrong one and AUTH-006 to the right one', async () => {
        await enroll();

        const wrong = await withPassword(post(MFA_ENDPOINTS.SETUP), 'another-password').expect(400);
        const right = await withPassword(post(MFA_ENDPOINTS.SETUP)).expect(409);
        const missing = await post(MFA_ENDPOINTS.SETUP).expect(400);

        expect(wrong.body).toMatchObject({ errorCode: 'AUTH-008' });
        expect(right.body).toMatchObject({ errorCode: 'AUTH-006' });
        expect(missing.body).toMatchObject({ errorCode: 'GLOBAL-001' });
      });

      it('does not ask confirm for the password', async () => {
        const { secret } = await setUp();

        await post(MFA_ENDPOINTS.CONFIRM, { code: totpCode(secret as string) }).expect(201);
      });
    });
  });

  describe('confirm', () => {
    it('answers 409 AUTH-007 with no setup in progress', async () => {
      const response = await post(MFA_ENDPOINTS.CONFIRM, { code: '123456' }).expect(409);

      expect(response.body).toMatchObject({ errorCode: 'AUTH-007' });
    });

    it('answers 400 AUTH-008 for a wrong code and keeps the setup pending', async () => {
      const { secret } = await setUp();
      const wrong = totpCode(secret as string) === '000000' ? '000001' : '000000';

      const response = await post(MFA_ENDPOINTS.CONFIRM, { code: wrong }).expect(400);

      expect(response.body).toMatchObject({ errorCode: 'AUTH-008' });
      expect((await get(MFA_ENDPOINTS.STATUS)).body).toMatchObject({ enabled: false });
    });

    it('answers ten recovery codes once and the status is never able to read them again (AC4)', async () => {
      const { recoveryCodes } = await enroll();

      expect(recoveryCodes).toHaveLength(10);
      const status = JSON.stringify((await get(MFA_ENDPOINTS.STATUS)).body);
      for (const code of recoveryCodes) expect(status).not.toContain(code);
    });

    it('answers 409 AUTH-006 when it is already confirmed', async () => {
      await enroll();

      await post(MFA_ENDPOINTS.CONFIRM, { code: '123456' }).expect(409);
    });

    it('limits guessing the confirmation code (THROTTLE.AUTH)', async () => {
      await setUp();
      const statuses: number[] = [];
      for (let attempt = 0; attempt < 12; attempt++) {
        statuses.push((await post(MFA_ENDPOINTS.CONFIRM, { code: '000000' })).status);
      }

      expect(statuses).toContain(429);
    });
  });

  describe('the whole journey (AC3, AC4, AC5)', () => {
    it('enroll, sign in with a code, sign in with a recovery code once, regenerate, disable', async () => {
      const { secret, recoveryCodes } = await enroll();

      // Sign in with an authenticator code.
      const withCode = await loginWithSecondFactor(await freshTotpCode(dataSource, user.id, secret));
      expect(withCode.token.split('.')).toHaveLength(3);

      // Sign in with a recovery code: works once.
      const withRecovery = await loginWithSecondFactor(recoveryCodes[0]);
      expect(withRecovery.refreshToken).toBeDefined();
      const challenge = (await loginRequest().expect(201)).body as Challenge;
      const reuse = await request(server())
        .post(authUrl(AUTH_ENDPOINTS.MFA))
        .send({ challengeToken: challenge.challengeToken, code: recoveryCodes[0] })
        .expect(201);
      expect(reuse.text).toBe('false');
      expect((await get(MFA_ENDPOINTS.STATUS, withCode.token)).body).toMatchObject({ recoveryCodesRemaining: 9 });

      // Regenerate: password plus a code; the old set stops working.
      const regenerated = await withPassword(
        post(MFA_ENDPOINTS.RECOVERY_CODES, { code: recoveryCodes[1] }, withCode.token)
      ).expect(201);
      const fresh = (regenerated.body as Codes).recoveryCodes as string[];
      expect(fresh).toHaveLength(10);
      const stale = (await loginRequest().expect(201)).body as Challenge;
      const staleTry = await request(server())
        .post(authUrl(AUTH_ENDPOINTS.MFA))
        .send({ challengeToken: stale.challengeToken, code: recoveryCodes[2] })
        .expect(201);
      expect(staleTry.text).toBe('false');
      await dataSource.query('UPDATE "users" SET "failedLoginAttempts" = 0, "lockedUntil" = NULL WHERE id = $1', [
        user.id,
      ]);

      // Disable: password plus a code; the refresh tokens die and the login is the password alone again.
      await withPassword(post(MFA_ENDPOINTS.DISABLE, { code: fresh[0] }, withCode.token)).expect(201);
      await request(server())
        .post(authUrl(AUTH_ENDPOINTS.REFRESH))
        .send({ refreshToken: withCode.refreshToken })
        .expect(401);
      const plain = (await loginRequest().expect(201)).body as Session;
      expect(plain.token).toBeDefined();
      expect(await dataSource.query('SELECT 1 FROM "user_mfa"')).toHaveLength(0);
      expect(await dataSource.query('SELECT 1 FROM "mfa_recovery_code"')).toHaveLength(0);
    });

    it('refuses to disable or regenerate with a wrong password, a wrong code or no password, and counts the failure', async () => {
      const { recoveryCodes } = await enroll();

      await withPassword(post(MFA_ENDPOINTS.DISABLE, { code: recoveryCodes[0] }), 'another-password').expect(400);
      const wrongCode = await withPassword(post(MFA_ENDPOINTS.DISABLE, { code: 'AAAAA-AAAAA' })).expect(400);
      await post(MFA_ENDPOINTS.RECOVERY_CODES, { code: recoveryCodes[1] }).expect(400);

      expect(wrongCode.body).toMatchObject({ errorCode: 'AUTH-008' });
      const [row] = await dataSource.query<{ failedLoginAttempts: number }[]>(
        'SELECT "failedLoginAttempts" FROM "users" WHERE id = $1',
        [user.id]
      );
      expect(row.failedLoginAttempts).toBe(2);
      expect((await get(MFA_ENDPOINTS.STATUS)).body).toMatchObject({ enabled: true });
    });

    describe('a right code with a wrong password spends nothing (finding 6)', () => {
      const lastStep = async () =>
        (
          await dataSource.query<{ lastUsedStep: string | null }[]>(
            'SELECT "lastUsedStep" FROM "user_mfa" WHERE "userId" = $1',
            [user.id]
          )
        )[0].lastUsedStep;
      const failures = async () =>
        (
          await dataSource.query<{ failedLoginAttempts: number }[]>(
            'SELECT "failedLoginAttempts" FROM "users" WHERE id = $1',
            [user.id]
          )
        )[0].failedLoginAttempts;

      for (const route of [MFA_ENDPOINTS.DISABLE, MFA_ENDPOINTS.RECOVERY_CODES]) {
        it(`${route}: the TOTP step stays unaccepted, one failure counts, and the same code works with the right password`, async () => {
          const { secret } = await enroll();
          const code = await freshTotpCode(dataSource, user.id, secret);

          const wrong = await withPassword(post(route, { code }), 'another-password').expect(400);

          expect(wrong.body).toMatchObject({ errorCode: 'AUTH-008' });
          expect(await lastStep()).toBeNull();
          expect(await failures()).toBe(1);
          await withPassword(post(route, { code })).expect(201);
          // Disable removes the secret row with the step; regenerate keeps it, now with the step spent.
          if (route === MFA_ENDPOINTS.RECOVERY_CODES) expect(await lastStep()).not.toBeNull();
          else expect((await get(MFA_ENDPOINTS.STATUS)).body).toMatchObject({ enabled: false });
        });

        it(`${route}: the recovery code stays unspent with a wrong password and is spent once with the right one`, async () => {
          const { recoveryCodes } = await enroll();

          const wrong = await withPassword(post(route, { code: recoveryCodes[0] }), 'another-password').expect(400);

          expect(wrong.body).toMatchObject({ errorCode: 'AUTH-008' });
          expect(await failures()).toBe(1);
          expect((await get(MFA_ENDPOINTS.STATUS)).body).toMatchObject({ recoveryCodesRemaining: 10 });
          if (route === MFA_ENDPOINTS.RECOVERY_CODES) {
            await withPassword(post(route, { code: recoveryCodes[0] })).expect(201);
            // Spent exactly once, then replaced by a whole new set.
            expect((await get(MFA_ENDPOINTS.STATUS)).body).toMatchObject({ recoveryCodesRemaining: 10 });
            await withPassword(post(route, { code: recoveryCodes[0] })).expect(400);
          } else {
            await withPassword(post(route, { code: recoveryCodes[0] })).expect(201);
            expect((await get(MFA_ENDPOINTS.STATUS)).body).toMatchObject({ enabled: false });
          }
        });
      }

      it('two parallel requests with one recovery code and the right password: exactly one wins', async () => {
        const { recoveryCodes } = await enroll();

        const results = await Promise.all([
          withPassword(post(MFA_ENDPOINTS.RECOVERY_CODES, { code: recoveryCodes[0] })),
          withPassword(post(MFA_ENDPOINTS.RECOVERY_CODES, { code: recoveryCodes[0] })),
        ]);

        expect(results.map((result) => result.status).sort()).toEqual([201, 400]);
      });

      it('two parallel requests with one TOTP code and the right password: exactly one wins', async () => {
        const { secret } = await enroll();
        const code = await freshTotpCode(dataSource, user.id, secret);

        const results = await Promise.all([
          withPassword(post(MFA_ENDPOINTS.RECOVERY_CODES, { code })),
          withPassword(post(MFA_ENDPOINTS.RECOVERY_CODES, { code })),
        ]);

        expect(results.map((result) => result.status).sort()).toEqual([201, 400]);
      });
    });

    it('refuses a locked account', async () => {
      const { recoveryCodes } = await enroll();
      await dataSource.query(`UPDATE "users" SET "lockedUntil" = now() + interval '10 minutes' WHERE id = $1`, [
        user.id,
      ]);

      await withPassword(post(MFA_ENDPOINTS.DISABLE, { code: recoveryCodes[0] })).expect(429);
    });
  });

  describe('idempotency and secrets (AC5)', () => {
    const storedAnswers = async () =>
      (await dataSource.query<{ responseBody: unknown }[]>('SELECT * FROM "idempotency_key"')).map((row) =>
        JSON.stringify(row)
      );

    it('keeps no secret and no recovery code in the idempotency store, and a replay answers null for them', async () => {
      const key = randomUUID();
      const first = (await withPassword(post(MFA_ENDPOINTS.SETUP)).set('Idempotency-Key', key).expect(201))
        .body as Setup;
      const replay = (await withPassword(post(MFA_ENDPOINTS.SETUP)).set('Idempotency-Key', key).expect(201))
        .body as Setup;
      expect(first.secret).not.toBeNull();
      expect(replay).toEqual({ secret: null, otpauthUri: null });

      const confirmKey = randomUUID();
      const confirmed = (
        await post(MFA_ENDPOINTS.CONFIRM, { code: totpCode(first.secret as string) })
          .set('Idempotency-Key', confirmKey)
          .expect(201)
      ).body as Codes;
      const confirmReplay = (
        await post(MFA_ENDPOINTS.CONFIRM, { code: totpCode(first.secret as string) })
          .set('Idempotency-Key', confirmKey)
          .expect(201)
      ).body as Codes;
      expect(confirmReplay).toEqual({ recoveryCodes: null });

      const stored = (await storedAnswers()).join('\n');
      expect(stored).not.toContain(first.secret as string);
      expect(stored).not.toContain('otpauth://');
      for (const code of confirmed.recoveryCodes as string[]) expect(stored).not.toContain(code);
    });

    it('writes no secret, URI, challenge, code or recovery code to the audit log, the error log or the process logs', async () => {
      const output: string[] = [];
      const capture = (chunk: unknown) => {
        output.push(String(chunk));
        return true;
      };
      vi.spyOn(process.stdout, 'write').mockImplementation(capture);
      vi.spyOn(process.stderr, 'write').mockImplementation(capture);

      const { secret, otpauthUri } = await setUp();
      const code = totpCode(secret as string);
      const recoveryCodes = ((await post(MFA_ENDPOINTS.CONFIRM, { code }).expect(201)).body as Codes)
        .recoveryCodes as string[];
      const challenge = (await loginRequest().expect(201)).body as Challenge;
      await request(server())
        .post(authUrl(AUTH_ENDPOINTS.MFA))
        .send({ challengeToken: challenge.challengeToken, code: '000000' })
        .expect(201);
      await request(server())
        .post(authUrl(AUTH_ENDPOINTS.MFA))
        .send({ challengeToken: challenge.challengeToken, code: recoveryCodes[0] })
        .expect(201);
      await withPassword(post(MFA_ENDPOINTS.DISABLE, { code: 'AAAAA-AAAAA' })).expect(400);
      await vi.waitFor(async () =>
        expect(await dataSource.query<unknown[]>('SELECT 1 FROM "log"')).not.toHaveLength(0)
      );
      vi.restoreAllMocks();

      const logs = JSON.stringify(await dataSource.query('SELECT * FROM "log"'));
      const errors = JSON.stringify(await dataSource.query('SELECT * FROM "log_error"'));
      const everything = [logs, errors, output.join('')].join('\n');
      for (const sensitive of [
        secret as string,
        otpauthUri as string,
        challenge.challengeToken,
        code,
        TEST_PASSWORD,
        base64(TEST_PASSWORD),
        ...recoveryCodes,
        ...recoveryCodes.map((recoveryCode) => recoveryCode.replace('-', '')),
      ]) {
        expect(everything).not.toContain(sensitive);
      }
      expect(logs).toContain('mfa');
    });
  });
});
