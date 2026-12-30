// libraries
import { randomUUID } from 'crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import Redis from 'ioredis';

// testing
import {
  TEST_PASSWORD,
  TestEmail,
  createTestApp,
  insertOverride,
  insertUser,
  resetDatabase,
  roleIdOf,
  seedCatalog,
  setUserRole,
} from '../../testing/create-test-app';

// constant
import { REDIS_CLIENT } from '../../common/constants/global/redis.constants';
import * as AUTH_ENDPOINTS from '../authentication/constants/authentication.endpoints.json';
import * as WORKSPACE_KEY from '../../common/constants/global/workspace-keys.json';
import * as ACTION_KEY from '../../common/constants/global/action-keys.json';
import * as USER_ENDPOINTS from '../../repositories/user/constants/user.endpoints.json';
import { UserService } from '../../repositories/user/user.service';
import * as ADMIN_ENDPOINTS from '../user-administration/constants/user-administration.endpoints.json';
import * as ACTIVATION_ENDPOINTS from './constants/account-activation.endpoints.json';

const base64 = (value: string) => Buffer.from(value).toString('base64');
const authUrl = (route: string) => `/api/v1/${AUTH_ENDPOINTS.CONTROLLER_PATH}/${route}`;
const activateUrl = authUrl(ACTIVATION_ENDPOINTS.ACTIVATE);
const adminUrl = (route: string) => `/api/v1/${ADMIN_ENDPOINTS.CONTROLLER_PATH}/${route}`;
const createUrl = adminUrl(ADMIN_ENDPOINTS.CREATE_USER);
const resendUrl = (id: number) => adminUrl(ADMIN_ENDPOINTS.RESEND_ACTIVATION.replace(':id', String(id)));
const temporaryUrl = (id: number) => adminUrl(ADMIN_ENDPOINTS.TEMPORARY_PASSWORD.replace(':id', String(id)));

const NEW_PASSWORD = 'Una-clave-larga-2026';

describe('Account activation by link (integration)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let sentEmails: TestEmail[];
  let resetRateLimits: () => void;
  let adminToken: string;
  let memberToken: string;
  let memberRoleId: number;
  let memberId: number;

  const server = () => app.getHttpServer() as App;
  const newUser = (suffix = '') => ({
    name: 'Grace Hopper',
    nickName: `grace${suffix}`,
    email: `grace${suffix}@example.com`,
    roleId: memberRoleId,
  });

  const tokenFor = async (email: string, password = TEST_PASSWORD): Promise<string> => {
    const response = await request(server())
      .post(authUrl(AUTH_ENDPOINTS.LOGIN))
      .set('credential-auth', base64(password))
      .send({ email })
      .expect(201);
    return (response.body as { token: string }).token;
  };

  const post = (url: string, token: string, key: string = randomUUID()) =>
    request(server()).post(url).set('Authorization', `Bearer ${token}`).set('Idempotency-Key', key);

  const invite = async (suffix = ''): Promise<number> =>
    ((await post(createUrl, adminToken).send(newUser(suffix)).expect(201)).body as { id: number }).id;

  // The token of the latest email sent to that address.
  const linkTokenOf = async (email: string, minimum = 1): Promise<string> => {
    await vi.waitFor(() =>
      expect(sentEmails.filter((mail) => mail.to === email).length).toBeGreaterThanOrEqual(minimum)
    );
    const mails = sentEmails.filter((mail) => mail.to === email);
    return /\/activate\?token=([A-Za-z0-9_-]{43})/.exec(mails[mails.length - 1].html)?.[1] as string;
  };

  const activate = (token: string, password = NEW_PASSWORD) =>
    request(server())
      .post(activateUrl)
      .set('Idempotency-Key', randomUUID())
      .set('credential-auth', base64(password))
      .send({ token });

  const login = (email: string, password: string) =>
    request(server()).post(authUrl(AUTH_ENDPOINTS.LOGIN)).set('credential-auth', base64(password)).send({ email });

  beforeAll(async () => {
    ({ app, dataSource, sentEmails, resetRateLimits } = await createTestApp());
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
    await seedCatalog(dataSource);
    resetRateLimits();
    sentEmails.length = 0;
    memberRoleId = await roleIdOf(dataSource, 'member');
    const admin = await insertUser(dataSource, { email: 'admin@example.com' });
    await setUserRole(dataSource, admin.id, 'admin');
    adminToken = await tokenFor(admin.email);
    const member = await insertUser(dataSource, { email: 'member@example.com' });
    await setUserRole(dataSource, member.id, 'member');
    memberId = member.id;
    memberToken = await tokenFor(member.email);
  });

  describe('POST /authentication/activate', () => {
    it('lets the person choose a password with the link and sign in without being forced to change it (AC2, AC3)', async () => {
      await invite();
      const token = await linkTokenOf(newUser().email);

      const response = await activate(token);

      expect(response.status).toBe(201);
      expect(response.body).toEqual({ email: newUser().email });
      const session = await login(newUser().email, NEW_PASSWORD).expect(201);
      expect(session.body).toMatchObject({ mustChangePassword: false });
      const [row] = await dataSource.query<{ mustChangePassword: boolean }[]>(
        'SELECT "mustChangePassword" FROM "users" WHERE email = $1',
        [newUser().email]
      );
      expect(row.mustChangePassword).toBe(false);
    });

    it('works once: the same link answers the generic error afterwards (AC2)', async () => {
      await invite();
      const token = await linkTokenOf(newUser().email);
      await activate(token).expect(201);

      const second = await activate(token, 'Otra-clave-larga-2027');

      expect(second.status).toBe(400);
      expect(second.body).toMatchObject({ errorCode: 'ACTIVATION-001' });
      await login(newUser().email, 'Otra-clave-larga-2027')
        .expect(201)
        .expect((res) => expect(res.text).toBe('false'));
    });

    it('answers the same error for an unknown, a malformed and an expired token (AC2)', async () => {
      await invite();
      const token = await linkTokenOf(newUser().email);
      const redis = app.get<Redis>(REDIS_CLIENT);
      for (const key of await redis.keys('activation:token:*')) await redis.del(key);

      const expired = await activate(token);
      const unknown = await activate('x'.repeat(43));
      const malformed = await request(server())
        .post(activateUrl)
        .set('Idempotency-Key', randomUUID())
        .set('credential-auth', base64(NEW_PASSWORD))
        .send({ token: 'short' });

      expect(expired.status).toBe(400);
      expect(expired.body).toMatchObject({ errorCode: 'ACTIVATION-001' });
      expect(unknown.status).toBe(400);
      expect(unknown.body).toMatchObject({ errorCode: 'ACTIVATION-001' });
      expect(malformed.status).toBe(400);
    });

    it('stores the link for 48 hours (D2)', async () => {
      await invite();

      const redis = app.get<Redis>(REDIS_CLIENT);
      const [key] = await redis.keys('activation:token:*');
      const ttl = await redis.ttl(key);
      expect(ttl).toBeGreaterThan(48 * 3600 - 60);
      expect(ttl).toBeLessThanOrEqual(48 * 3600);
      expect(key).not.toContain(await linkTokenOf(newUser().email));
    });

    it('refuses a password outside 10 to 128 characters and keeps the link usable (AC4)', async () => {
      await invite();
      const token = await linkTokenOf(newUser().email);

      const short = await activate(token, 'corta');
      const long = await activate(token, 'a'.repeat(129));

      expect(short.status).toBe(400);
      expect(short.body).toMatchObject({ errorCode: 'ACTIVATION-003' });
      expect(long.status).toBe(400);
      await activate(token).expect(201);
    });

    it('needs the credential-auth header (AC4)', async () => {
      await invite();
      const token = await linkTokenOf(newUser().email);

      const response = await request(server()).post(activateUrl).set('Idempotency-Key', randomUUID()).send({ token });

      expect(response.status).toBe(400);
    });

    it('refuses the link of a deleted account with the same generic error', async () => {
      const id = await invite();
      const token = await linkTokenOf(newUser().email);
      await dataSource.query('UPDATE "users" SET "deletedAt" = now() WHERE id = $1', [id]);

      const response = await activate(token);

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ errorCode: 'ACTIVATION-001' });
    });

    it('keeps the password and the token out of the audit log, the error log and the idempotency store (AC8)', async () => {
      await invite();
      const token = await linkTokenOf(newUser().email);
      await activate(token).expect(201);
      await activate(token, 'Mala-clave-larga-2028').expect(400);

      const everywhere = JSON.stringify([
        await dataSource.query('SELECT * FROM "log"'),
        await dataSource.query('SELECT * FROM "log_error"'),
        await dataSource.query('SELECT * FROM "idempotency_key"'),
      ]);
      expect(everywhere).not.toContain(token);
      expect(everywhere).not.toContain(NEW_PASSWORD);
      expect(everywhere).not.toContain(base64(NEW_PASSWORD));
    });
  });

  describe('POST /user/:id/resend-activation', () => {
    it('sends a new link and the previous one stops working (AC5)', async () => {
      const id = await invite();
      const first = await linkTokenOf(newUser().email);

      await post(resendUrl(id), adminToken).expect(201);
      const second = await linkTokenOf(newUser().email, 2);

      expect(second).not.toBe(first);
      expect((await activate(first)).status).toBe(400);
      await activate(second).expect(201);
    });

    it('answers 409 for an account that is already active and 404 for an unknown one (AC6)', async () => {
      const active = await post(resendUrl(memberId), adminToken);
      const unknown = await post(resendUrl(999_999), adminToken);

      expect(active.status).toBe(409);
      expect(active.body).toMatchObject({ errorCode: 'ACTIVATION-002' });
      expect(unknown.status).toBe(404);
    });

    it('needs USERS_ADMINISTRATION.CREATE and a token (AC6)', async () => {
      const id = await invite();

      await post(resendUrl(id), memberToken).expect(403);
      await request(server()).post(resendUrl(id)).expect(401);
    });
  });

  describe('POST /user/:id/temporary-password', () => {
    it('returns a password once, never cached, that works with a forced change (AC7)', async () => {
      const id = await invite();

      const response = await post(temporaryUrl(id), adminToken).expect(201);

      const { temporaryPassword } = response.body as { temporaryPassword: string };
      expect(response.headers['cache-control']).toBe('no-store');
      expect(temporaryPassword).toHaveLength(16);
      const session = await login(newUser().email, temporaryPassword).expect(201);
      expect(session.body).toMatchObject({ mustChangePassword: true });
    });

    it('cancels the pending link and answers a replay of the same key without the password (AC7)', async () => {
      const id = await invite();
      const token = await linkTokenOf(newUser().email);
      const key = randomUUID();

      const first = await post(temporaryUrl(id), adminToken, key).expect(201);
      const replay = await post(temporaryUrl(id), adminToken, key).expect(201);

      expect((first.body as { temporaryPassword: string }).temporaryPassword).toHaveLength(16);
      expect(replay.body).toEqual({ temporaryPassword: null });
      expect((await activate(token)).status).toBe(400);
    });

    it('closes the sessions of the account (AC7)', async () => {
      const id = await invite();
      const first = await post(temporaryUrl(id), adminToken).expect(201);
      const session = await login(
        newUser().email,
        (first.body as { temporaryPassword: string }).temporaryPassword
      ).expect(201);
      const { refreshToken } = session.body as { refreshToken: string };

      await post(temporaryUrl(id), adminToken).expect(201);

      await request(server()).post(authUrl(AUTH_ENDPOINTS.REFRESH)).send({ refreshToken }).expect(401);
    });

    it('refuses an account that is already active, so it cannot be used to take one over (AC6)', async () => {
      const response = await post(temporaryUrl(memberId), adminToken);

      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ errorCode: 'ACTIVATION-002' });
      await login('member@example.com', TEST_PASSWORD).expect(201);
    });

    it('needs USERS_ADMINISTRATION.CREATE and a token (AC6)', async () => {
      const id = await invite();

      await post(temporaryUrl(id), memberToken).expect(403);
      await request(server()).post(temporaryUrl(id)).expect(401);
    });
  });

  describe('what changes between the check and the write', () => {
    it('does not overwrite the password chosen by the person when they activate while the administrator generates one (race)', async () => {
      const id = await invite();
      const token = await linkTokenOf(newUser().email);
      await activate(token).expect(201);
      const [pending] = await dataSource.query<Record<string, unknown>[]>('SELECT * FROM "users" WHERE id = $1', [id]);
      // The administrator's check still saw the account pending: the write must not trust it.
      const stale = vi
        .spyOn(app.get(UserService), 'findOneOrThrow')
        .mockResolvedValue({ ...pending, mustChangePassword: true } as never);
      try {
        const response = await post(temporaryUrl(id), adminToken);

        expect(response.status).toBe(409);
        expect(response.body).toMatchObject({ errorCode: 'ACTIVATION-002' });
      } finally {
        stale.mockRestore();
      }
      await login(newUser().email, NEW_PASSWORD)
        .expect(201)
        .expect((res) => expect((res.body as { token?: string }).token).toBeDefined());
    });

    it('stops the link that went to the old address when the email of a pending account is corrected', async () => {
      const id = await invite();
      const oldLink = await linkTokenOf(newUser().email);
      await request(server())
        .put(`/api/v1/${USER_ENDPOINTS.CONTROLLER_PATH}/${USER_ENDPOINTS.ADMIN_UPDATE.replace(':id', String(id))}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('Idempotency-Key', randomUUID())
        .send({ email: 'corrected@example.com' })
        .expect(200);

      const old = await activate(oldLink);

      expect(old.status).toBe(400);
      expect(old.body).toMatchObject({ errorCode: 'ACTIVATION-001' });
      await post(resendUrl(id), adminToken).expect(201);
      const fresh = await linkTokenOf('corrected@example.com');
      const response = await activate(fresh);
      expect(response.status).toBe(201);
      expect(response.body).toEqual({ email: 'corrected@example.com' });
    });
  });

  describe('who may act on a pending account (privilege escalation guard)', () => {
    let creatorToken: string;

    beforeEach(async () => {
      const creator = await insertUser(dataSource, { email: 'creator@example.com' });
      await setUserRole(dataSource, creator.id, 'member');
      await insertOverride(
        dataSource,
        creator.id,
        `${WORKSPACE_KEY.USERS_ADMINISTRATION}.${ACTION_KEY.CREATE}`,
        'grant'
      );
      creatorToken = await tokenFor(creator.email);
    });

    const inviteAdmin = async (): Promise<number> =>
      (
        (
          await post(createUrl, adminToken)
            .send({ ...newUser('3'), roleId: await roleIdOf(dataSource, 'admin') })
            .expect(201)
        ).body as { id: number }
      ).id;

    it('refuses the temporary password of a pending account with a higher role, and changes nothing (AC6)', async () => {
      const id = await inviteAdmin();
      const token = await linkTokenOf(newUser('3').email);

      const response = await post(temporaryUrl(id), creatorToken);

      expect(response.status).toBe(403);
      expect(response.body).toMatchObject({ errorCode: 'USER-007' });
      expect(JSON.stringify(response.body)).not.toContain('temporaryPassword');
      await activate(token).expect(201);
    });

    it('refuses to resend the invitation of a pending account with a higher role (AC6)', async () => {
      const id = await inviteAdmin();

      const response = await post(resendUrl(id), creatorToken);

      expect(response.status).toBe(403);
      expect(sentEmails.filter((mail) => mail.to === newUser('3').email)).toHaveLength(1);
    });

    it('allows both for a pending account whose permissions are among the actor ones', async () => {
      const id = await invite('4');

      await post(resendUrl(id), creatorToken).expect(201);
      const response = await post(temporaryUrl(id), creatorToken).expect(201);

      expect((response.body as { temporaryPassword: string }).temporaryPassword).toHaveLength(16);
    });

    it('lets an administrator with PERMISSIONS_ADMINISTRATION.MANAGE act on any pending account', async () => {
      const id = await inviteAdmin();

      await post(temporaryUrl(id), adminToken).expect(201);
    });
  });

  it('does not fail the creation when the queue cannot take the email (AC9)', async () => {
    const redis = app.get<Redis>(REDIS_CLIENT);
    const original = redis.eval.bind(redis);
    const spy = vi.spyOn(redis, 'eval').mockRejectedValue(new Error('redis down'));
    try {
      const response = await post(createUrl, adminToken).send(newUser('2'));

      expect(response.status).toBe(201);
    } finally {
      spy.mockRestore();
      redis.eval = original;
    }
    const id = (
      await dataSource.query<{ id: number }[]>('SELECT id FROM "users" WHERE email = $1', [newUser('2').email])
    )[0].id;
    await post(resendUrl(id), adminToken).expect(201);
  });
});
