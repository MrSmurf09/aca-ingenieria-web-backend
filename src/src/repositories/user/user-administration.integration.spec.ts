// libraries
import request from 'supertest';
import type { App } from 'supertest/types';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';

// testing
import {
  TEST_PASSWORD,
  TestEmail,
  createTestApp,
  insertUser,
  resetDatabase,
  seedCatalog,
  setUserRole,
} from '../../testing/create-test-app';

// constant
import * as AUTH_ENDPOINTS from '../../core/authentication/constants/authentication.endpoints.json';
import * as USER_ENDPOINTS from './constants/user.endpoints.json';

const base64 = (value: string) => Buffer.from(value).toString('base64');
const authUrl = (route: string) => `/api/v1/${AUTH_ENDPOINTS.CONTROLLER_PATH}/${route}`;
const userUrl = (route: string, id?: number) =>
  `/api/v1/${USER_ENDPOINTS.CONTROLLER_PATH}/${route.replace(':id', String(id))}`;

describe('User administration (integration)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let sentEmails: TestEmail[];
  let resetRateLimits: () => void;
  let adminToken: string;
  let memberToken: string;
  let memberId: number;

  const server = () => app.getHttpServer() as App;

  const login = (email: string, password = TEST_PASSWORD) =>
    request(server()).post(authUrl(AUTH_ENDPOINTS.LOGIN)).set('credential-auth', base64(password)).send({ email });

  const tokenFor = async (email: string): Promise<string> => {
    const response = await login(email);
    expect(response.status).toBe(201);
    return (response.body as { token: string }).token;
  };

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

    const admin = await insertUser(dataSource, { email: 'admin@example.com' });
    await setUserRole(dataSource, admin.id, 'admin');
    const member = await insertUser(dataSource, { email: 'member@example.com' });
    await setUserRole(dataSource, member.id, 'member');

    adminToken = await tokenFor(admin.email);
    memberToken = await tokenFor(member.email);
    memberId = member.id;
  });

  describe('GET /user/list-users', () => {
    it('lists every user with the role key and never a password', async () => {
      const response = await request(server())
        .get(userUrl(USER_ENDPOINTS.LIST_USERS))
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      // Paging, search and filters: user-list.integration.spec.ts.
      const { items: users, total } = response.body as { items: Record<string, unknown>[]; total: number };
      expect(total).toBe(2);
      expect(users).toHaveLength(2);
      expect(users).toContainEqual({
        id: memberId,
        name: 'Ada Lovelace',
        nickName: 'member',
        email: 'member@example.com',
        isState: true,
        roleKey: 'member',
        avatarFileId: null,
        pendingActivation: false,
      });
      for (const user of users) {
        expect(user).not.toHaveProperty('password');
        expect(user).not.toHaveProperty('failedLoginAttempts');
      }
    });

    it('answers 403 to a member', async () => {
      await request(server())
        .get(userUrl(USER_ENDPOINTS.LIST_USERS))
        .set('Authorization', `Bearer ${memberToken}`)
        .expect(403);
    });
  });

  describe('GET /user/find-one/:id', () => {
    it('returns one user without sensitive data', async () => {
      const response = await request(server())
        .get(userUrl(USER_ENDPOINTS.FIND_ONE, memberId))
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(response.body).toMatchObject({ id: memberId, email: 'member@example.com', roleKey: 'member' });
      expect(response.body).not.toHaveProperty('password');
    });

    it('answers 404 for an unknown user', async () => {
      const response = await request(server())
        .get(userUrl(USER_ENDPOINTS.FIND_ONE, 999_999))
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(404);

      expect(response.body).toMatchObject({ errorCode: 'USER-004' });
    });

    it('answers 403 to a member', async () => {
      await request(server())
        .get(userUrl(USER_ENDPOINTS.FIND_ONE, memberId))
        .set('Authorization', `Bearer ${memberToken}`)
        .expect(403);
    });
  });

  describe('PUT /user/admin-update/:id', () => {
    it("updates another user's basic data", async () => {
      await request(server())
        .put(userUrl(USER_ENDPOINTS.ADMIN_UPDATE, memberId))
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Augusta Ada King' })
        .expect(200);

      const [row] = await dataSource.query<{ name: string }[]>('SELECT "name" FROM "users" WHERE "id" = $1', [
        memberId,
      ]);
      expect(row.name).toBe('Augusta Ada King');
    });

    it('disabling an account (isState false) blocks its existing token', async () => {
      await request(server())
        .put(userUrl(USER_ENDPOINTS.ADMIN_UPDATE, memberId))
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ isState: false })
        .expect(200);

      await request(server()).get(userUrl(USER_ENDPOINTS.ME)).set('Authorization', `Bearer ${memberToken}`).expect(401);
    });

    it('rejects a password in the body', async () => {
      await request(server())
        .put(userUrl(USER_ENDPOINTS.ADMIN_UPDATE, memberId))
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ password: 'Stolen-Password-9*' })
        .expect(400);
    });

    it("rejects another user's nickname", async () => {
      const response = await request(server())
        .put(userUrl(USER_ENDPOINTS.ADMIN_UPDATE, memberId))
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ nickName: 'admin' })
        .expect(409);

      expect(response.body).toMatchObject({ errorCode: 'USER-002' });
    });

    it('answers 404 for an unknown user', async () => {
      await request(server())
        .put(userUrl(USER_ENDPOINTS.ADMIN_UPDATE, 999_999))
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Nobody' })
        .expect(404);
    });

    it('answers 403 to a member', async () => {
      await request(server())
        .put(userUrl(USER_ENDPOINTS.ADMIN_UPDATE, memberId))
        .set('Authorization', `Bearer ${memberToken}`)
        .send({ name: 'Self Promoted' })
        .expect(403);
    });
  });
});
