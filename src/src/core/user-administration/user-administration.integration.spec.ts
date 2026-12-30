// libraries
import { randomUUID } from 'crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';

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

// repositories
import { UserIdentityRepository } from '../../repositories/user-identity/repositories/user-identity.repository';

// constant
import * as AUTH_ENDPOINTS from '../authentication/constants/authentication.endpoints.json';
import * as USER_ENDPOINTS from '../../repositories/user/constants/user.endpoints.json';
import * as ENDPOINTS from './constants/user-administration.endpoints.json';
import * as WORKSPACE_KEY from '../../common/constants/global/workspace-keys.json';
import * as ACTION_KEY from '../../common/constants/global/action-keys.json';

const base64 = (value: string) => Buffer.from(value).toString('base64');
const authUrl = (route: string) => `/api/v1/${AUTH_ENDPOINTS.CONTROLLER_PATH}/${route}`;
const removeUrl = (id: number) => `/api/v1/${ENDPOINTS.CONTROLLER_PATH}/${ENDPOINTS.REMOVE.replace(':id', String(id))}`;
const listUsersUrl = `/api/v1/${USER_ENDPOINTS.CONTROLLER_PATH}/${USER_ENDPOINTS.LIST_USERS}`;
const findOneUrl = (id: number) =>
  `/api/v1/${USER_ENDPOINTS.CONTROLLER_PATH}/${USER_ENDPOINTS.FIND_ONE.replace(':id', String(id))}`;
const createUrl = `/api/v1/${ENDPOINTS.CONTROLLER_PATH}/${ENDPOINTS.CREATE_USER}`;

interface Created {
  id: number;
}

describe('User administration: create (integration)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let sentEmails: TestEmail[];
  let resetRateLimits: () => void;
  let adminToken: string;
  let memberToken: string;
  let memberRoleId: number;
  let adminId: number;
  let memberId: number;

  const server = () => app.getHttpServer() as App;
  const newUser = () => ({ name: 'Grace Hopper', nickName: 'grace', email: 'grace@example.com', roleId: memberRoleId });

  const tokenFor = async (email: string, password = TEST_PASSWORD): Promise<string> => {
    const response = await request(server())
      .post(authUrl(AUTH_ENDPOINTS.LOGIN))
      .set('credential-auth', base64(password))
      .send({ email })
      .expect(201);
    return (response.body as { token: string }).token;
  };

  const create = (body: Record<string, unknown>, token = adminToken, key: string = randomUUID()) =>
    request(server()).post(createUrl).set('Authorization', `Bearer ${token}`).set('Idempotency-Key', key).send(body);

  const countUsers = async (): Promise<number> =>
    Number((await dataSource.query<{ count: string }[]>('SELECT count(*) FROM "users"'))[0].count);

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
    adminId = admin.id;
    adminToken = await tokenFor(admin.email);
    const member = await insertUser(dataSource, { email: 'member@example.com' });
    await setUserRole(dataSource, member.id, 'member');
    memberId = member.id;
    memberToken = await tokenFor(member.email);
  });

  describe('POST /user/create-user', () => {
    it('answers only the id: no password anywhere in the answer (AC1)', async () => {
      const response = await create(newUser());

      expect(response.status).toBe(201);
      const body = response.body as Created;
      expect(Object.keys(body)).toEqual(['id']);
      expect(typeof body.id).toBe('number');
    });

    it('stores the role, a pending account and only a hash of a password nobody knows (AC1)', async () => {
      const { id } = (await create(newUser()).expect(201)).body as Created;

      const [row] = await dataSource.query<{ roleId: number; mustChangePassword: boolean; password: string }[]>(
        'SELECT "roleId", "mustChangePassword", "password" FROM "users" WHERE "id" = $1',
        [id]
      );
      expect(row.roleId).toBe(memberRoleId);
      expect(row.mustChangePassword).toBe(true);
      expect(row.password).toMatch(/^\$argon2/);
    });

    it('gives the new account its password identity (phase 5, AC2)', async () => {
      const { id } = (await create(newUser()).expect(201)).body as Created;

      const rows = await dataSource.query<{ provider: string; providerUserId: string }[]>(
        'SELECT "provider", "providerUserId" FROM "user_identity" WHERE "userId" = $1',
        [id]
      );
      expect(rows).toEqual([{ provider: 'password', providerUserId: String(id) }]);
    });

    it('emails the activation link to the new user and shows the pending flag in the list (AC1)', async () => {
      const { id } = (await create(newUser()).expect(201)).body as Created;

      await vi.waitFor(() => expect(sentEmails.map((email) => email.to)).toContain(newUser().email));
      const [mail] = sentEmails.filter((email) => email.to === newUser().email);
      expect(mail.html).toMatch(/\/activate\?token=[A-Za-z0-9_-]{43}/);
      const list = await request(server()).get(listUsersUrl).set('Authorization', `Bearer ${adminToken}`).expect(200);
      const items = (list.body as { items: { id: number; pendingActivation: boolean }[] }).items;
      expect(items.find((item) => item.id === id)?.pendingActivation).toBe(true);
      expect(items.find((item) => item.id === memberId)?.pendingActivation).toBe(false);
    });

    it('keeps the activation token out of the audit log, the error log and the idempotency store (AC8)', async () => {
      await create(newUser()).expect(201);
      await vi.waitFor(() => expect(sentEmails.map((email) => email.to)).toContain(newUser().email));
      const token = /token=([A-Za-z0-9_-]{43})/.exec(sentEmails[0].html)?.[1] as string;

      const everywhere = JSON.stringify([
        await dataSource.query('SELECT * FROM "log"'),
        await dataSource.query('SELECT * FROM "log_error"'),
        await dataSource.query('SELECT * FROM "idempotency_key"'),
      ]);
      expect(token).toHaveLength(43);
      expect(everywhere).not.toContain(token);
    });

    it('answers a replay of the same key with the same id and creates nothing twice', async () => {
      const key = randomUUID();
      const first = (await create(newUser(), adminToken, key).expect(201)).body as Created;

      const replay = await create(newUser(), adminToken, key).expect(201);

      expect(replay.body).toEqual({ id: first.id });
      expect(await countUsers()).toBe(3);
    });

    it('creates the user and the identity in one transaction: a failing identity insert leaves no user (finding 5)', async () => {
      const insert = vi
        .spyOn(app.get(UserIdentityRepository), 'insertIfMissing')
        .mockRejectedValue(new Error('identity insert failed'));
      try {
        const response = await create(newUser());

        expect(response.status).toBe(500);
        expect(insert).toHaveBeenCalledTimes(1);
        // The identity insert received the transaction's query runner, not the default connection.
        expect(insert.mock.calls[0][1]).toBeDefined();
      } finally {
        insert.mockRestore();
      }

      expect(await countUsers()).toBe(2);
      expect(await dataSource.query('SELECT 1 FROM "users" WHERE email = $1', ['grace@example.com'])).toHaveLength(0);
      expect(
        await dataSource.query('SELECT 1 FROM "user_identity" WHERE "userId" NOT IN (SELECT id FROM "users")')
      ).toHaveLength(0);
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(sentEmails).toHaveLength(0);
    });

    it('creates both rows when nothing fails, and still answers 409 with no identity for a duplicate (finding 5)', async () => {
      const duplicate = await create({ ...newUser(), email: 'member@example.com' });
      expect(duplicate.status).toBe(409);
      const before = Number(
        (await dataSource.query<{ count: string }[]>('SELECT count(*) FROM "user_identity"'))[0].count
      );

      const { id } = (await create(newUser()).expect(201)).body as Created;

      expect(await countUsers()).toBe(3);
      const after = Number(
        (await dataSource.query<{ count: string }[]>('SELECT count(*) FROM "user_identity"'))[0].count
      );
      expect(after).toBe(before + 1);
      expect(await dataSource.query('SELECT 1 FROM "user_identity" WHERE "userId" = $1', [id])).toHaveLength(1);
    });

    it('rejects a duplicated email or nickname and creates nothing (AC4)', async () => {
      const email = await create({ ...newUser(), email: 'member@example.com' });
      const nickName = await create({ ...newUser(), nickName: 'member' });

      expect(email.status).toBe(409);
      expect(email.body).toMatchObject({ errorCode: 'USER-001' });
      expect(nickName.status).toBe(409);
      expect(nickName.body).toMatchObject({ errorCode: 'USER-002' });
      expect(await countUsers()).toBe(2);
    });

    it('frees the email and the nickname of a deleted user, so the same person can be created again', async () => {
      const first = (await create(newUser()).expect(201)).body as Created;
      await request(server()).delete(removeUrl(first.id)).set('Authorization', `Bearer ${adminToken}`).expect(200);

      const again = await create(newUser());

      expect(again.status).toBe(201);
      expect((again.body as Created).id).not.toBe(first.id);
      const rows = await dataSource.query<{ id: number; deletedAt: Date | null }[]>(
        'SELECT id, "deletedAt" FROM "users" WHERE email = $1 ORDER BY id',
        [newUser().email]
      );
      expect(rows).toHaveLength(2);
      expect(rows[0].deletedAt).not.toBeNull();
      expect(rows[1].deletedAt).toBeNull();
    });

    it('still refuses a second ACTIVE account with the same email or nickname, also at the database (AC4)', async () => {
      await create(newUser()).expect(201);

      const email = await create({ ...newUser(), nickName: 'other' });
      const nickName = await create({ ...newUser(), email: 'other@example.com' });
      const insert = dataSource.query(
        `INSERT INTO "users" ("name", "nickName", "email", "password") VALUES ('x', 'y', $1, 'h')`,
        [newUser().email]
      );

      expect(email.status).toBe(409);
      expect(nickName.status).toBe(409);
      await expect(insert).rejects.toMatchObject({ constraint: 'users_email_active_key' });
    });

    it('rejects an unknown role, a missing role and a role that is not a number (AC4)', async () => {
      const unknown = await create({ ...newUser(), roleId: 999_999 });
      const { name, nickName, email } = newUser();
      const missing = await create({ name, nickName, email });
      const text = await create({ ...newUser(), roleId: 'admin' });

      expect(unknown.status).toBe(400);
      expect(unknown.body).toMatchObject({ errorCode: 'PERMISSIONS-ADMIN-002' });
      expect(missing.status).toBe(400);
      expect(text.status).toBe(400);
      expect(await countUsers()).toBe(2);
    });

    it('needs USERS_ADMINISTRATION.CREATE and a token (AC5)', async () => {
      await create(newUser(), memberToken).expect(403);
      await request(server()).post(createUrl).send(newUser()).expect(401);
      expect(await countUsers()).toBe(2);
    });

    describe('role assignment (privilege escalation guard)', () => {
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

      it('refuses a role with permissions the actor lacks: 403, nothing created, no email', async () => {
        const response = await create({ ...newUser(), roleId: await roleIdOf(dataSource, 'admin') }, creatorToken);

        expect(response.status).toBe(403);
        expect(response.body).toMatchObject({ errorCode: 'USER-007' });
        expect(JSON.stringify(response.body)).not.toContain(`${WORKSPACE_KEY.PERMISSIONS_ADMINISTRATION}`);
        expect(await countUsers()).toBe(3);
        await new Promise((resolve) => setTimeout(resolve, 100));
        expect(sentEmails).toHaveLength(0);
      });

      it('allows a role whose permissions are a subset of the actor ones', async () => {
        const response = await create(newUser(), creatorToken);

        expect(response.status).toBe(201);
        expect(await countUsers()).toBe(4);
      });

      it('lets an actor with PERMISSIONS_ADMINISTRATION.MANAGE assign any role', async () => {
        const response = await create({ ...newUser(), roleId: await roleIdOf(dataSource, 'admin') }, adminToken);

        expect(response.status).toBe(201);
      });

      it('still answers 400 for an unknown role before any permission check', async () => {
        const response = await create({ ...newUser(), roleId: 999_999 }, creatorToken);

        expect(response.status).toBe(400);
        expect(response.body).toMatchObject({ errorCode: 'PERMISSIONS-ADMIN-002' });
      });
    });
  });
  describe('DELETE /user/:id', () => {
    const remove = (token: string, id: number) =>
      request(server()).delete(removeUrl(id)).set('Authorization', `Bearer ${token}`);

    const deletedAt = async (id: number): Promise<Date | null> =>
      (await dataSource.query<{ deletedAt: Date | null }[]>('SELECT "deletedAt" FROM "users" WHERE "id" = $1', [id]))[0]
        .deletedAt;

    it('soft-deletes the user: gone from the list and the detail, row kept (AC8)', async () => {
      const response = await remove(adminToken, memberId);

      expect(response.status).toBe(200);
      expect(response.text).toBe('true');
      expect(await deletedAt(memberId)).not.toBeNull();
      const list = await request(server()).get(listUsersUrl).set('Authorization', `Bearer ${adminToken}`).expect(200);
      expect((list.body as { items: { id: number }[] }).items.map((item) => item.id)).not.toContain(memberId);
      await request(server()).get(findOneUrl(memberId)).set('Authorization', `Bearer ${adminToken}`).expect(404);
    });

    it('closes the sessions of the deleted user: token, login and refresh stop working (AC8)', async () => {
      const login = await request(server())
        .post(authUrl(AUTH_ENDPOINTS.LOGIN))
        .set('credential-auth', base64(TEST_PASSWORD))
        .send({ email: 'member@example.com' })
        .expect(201);
      const { token, refreshToken } = login.body as { token: string; refreshToken: string };

      await remove(adminToken, memberId).expect(200);

      await request(server())
        .get(authUrl(AUTH_ENDPOINTS.VALIDATE_SESSION))
        .set('Authorization', `Bearer ${token}`)
        .expect(401);
      await request(server()).post(authUrl(AUTH_ENDPOINTS.REFRESH)).send({ refreshToken }).expect(401);
      const again = await request(server())
        .post(authUrl(AUTH_ENDPOINTS.LOGIN))
        .set('credential-auth', base64(TEST_PASSWORD))
        .send({ email: 'member@example.com' });
      expect(again.text).toBe('false');
    });

    it('answers USER-004 for an unknown user and for one already deleted (AC8)', async () => {
      const unknown = await remove(adminToken, 999_999);
      await remove(adminToken, memberId).expect(200);
      const twice = await remove(adminToken, memberId);

      expect(unknown.status).toBe(404);
      expect(unknown.body).toMatchObject({ errorCode: 'USER-004' });
      expect(twice.status).toBe(404);
    });

    it('refuses to delete your own account (AC9)', async () => {
      const response = await remove(adminToken, adminId);

      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ errorCode: 'USER-005' });
      expect(await deletedAt(adminId)).toBeNull();
    });

    it('refuses to delete the last active administrator (AC9)', async () => {
      await insertOverride(dataSource, memberId, 'USERS_ADMINISTRATION.DELETE', 'grant');
      const memberWithDelete = await tokenFor('member@example.com');

      const response = await remove(memberWithDelete, adminId);

      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ errorCode: 'USER-006' });
      expect(await deletedAt(adminId)).toBeNull();
    });

    it('does not count a deactivated administrator as one that remains (AC9)', async () => {
      const second = await insertUser(dataSource, { email: 'second.admin@example.com' });
      await setUserRole(dataSource, second.id, 'admin');
      await dataSource.query('UPDATE "users" SET "isState" = false WHERE "id" = $1', [second.id]);
      await insertOverride(dataSource, memberId, 'USERS_ADMINISTRATION.DELETE', 'grant');
      const memberWithDelete = await tokenFor('member@example.com');

      await remove(memberWithDelete, adminId).expect(409);
    });

    it('lets one of two administrators go, and never both when two deletes race (AC9)', async () => {
      const second = await insertUser(dataSource, { email: 'second.admin@example.com' });
      await setUserRole(dataSource, second.id, 'admin');
      const secondToken = await tokenFor(second.email);

      const [first, other] = await Promise.all([remove(adminToken, second.id), remove(secondToken, adminId)]);

      expect([first.status, other.status].filter((status) => status === 200)).toHaveLength(1);
      const active = await dataSource.query<{ count: string }[]>(
        `SELECT count(*) FROM "users" u JOIN "role" r ON r."id" = u."roleId" WHERE r."key" = 'admin' AND u."deletedAt" IS NULL`
      );
      expect(Number(active[0].count)).toBe(1);
    });

    it('needs USERS_ADMINISTRATION.DELETE and a token (AC10)', async () => {
      await remove(memberToken, adminId).expect(403);
      await request(server()).delete(removeUrl(memberId)).expect(401);
      expect(await deletedAt(memberId)).toBeNull();
    });
  });
});
