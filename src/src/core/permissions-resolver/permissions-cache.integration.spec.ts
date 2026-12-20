// libraries
import request from 'supertest';
import type { App } from 'supertest/types';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import Redis from 'ioredis';

// testing
import {
  TEST_PASSWORD,
  createTestApp,
  insertUser,
  resetDatabase,
  seedCatalog,
  setUserRole,
} from '../../testing/create-test-app';

// constants
import { REDIS_CLIENT } from '../../common/constants/global/redis.constants';
import * as AUTH_ENDPOINTS from '../authentication/constants/authentication.endpoints.json';
import * as USER_ENDPOINTS from '../../repositories/user/constants/user.endpoints.json';

// services
import { RoleService } from '../../repositories/role/role.service';

const base64 = (value: string) => Buffer.from(value).toString('base64');
const authUrl = (route: string) => `/api/v1/${AUTH_ENDPOINTS.CONTROLLER_PATH}/${route}`;
// Behind @RequirePermission(USERS_ADMINISTRATION, VIEW): every call goes through the guard and the resolver.
const listUsersUrl = `/api/v1/${USER_ENDPOINTS.CONTROLLER_PATH}/${USER_ENDPOINTS.LIST_USERS}`;

describe('Permissions cache (integration)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let redis: Redis;
  let resetRateLimits: () => void;
  let roleKeysLookup: ReturnType<typeof vi.spyOn>;
  let adminId: number;
  let token: string;

  const server = () => app.getHttpServer() as App;
  const listUsers = () => request(server()).get(listUsersUrl).set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    ({ app, dataSource, resetRateLimits } = await createTestApp());
    redis = app.get<Redis>(REDIS_CLIENT);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
    await seedCatalog(dataSource);
    resetRateLimits();
    const admin = await insertUser(dataSource);
    adminId = admin.id;
    await setUserRole(dataSource, admin.id, 'admin');
    const login = await request(server())
      .post(authUrl(AUTH_ENDPOINTS.LOGIN))
      .set('credential-auth', base64(TEST_PASSWORD))
      .send({ email: admin.email })
      .expect(201);
    token = (login.body as { token: string }).token;
    roleKeysLookup = vi.spyOn(app.get(RoleService, { strict: false }), 'getPermissionKeysForRole');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('resolves the permissions of a user from PostgreSQL once for two protected requests (AC6)', async () => {
    await listUsers().expect(200);
    await listUsers().expect(200);

    expect(roleKeysLookup).toHaveBeenCalledTimes(1);
    expect(await redis.exists(`permissions:user:${adminId}`)).toBe(1);
  });

  it('keeps nothing but permission keys and the role id in the cached value', async () => {
    await listUsers().expect(200);

    const cached = JSON.parse((await redis.get(`permissions:user:${adminId}`)) as string) as Record<string, unknown>;
    expect(Object.keys(cached).sort()).toEqual(['keys', 'roleId']);
    expect(cached.keys).toContain('USERS_ADMINISTRATION.VIEW');
  });

  it('expires the entry after the TTL and resolves again (AC8)', async () => {
    await listUsers().expect(200);
    const key = `permissions:user:${adminId}`;
    // The configured TTL is in force (default 300 s)...
    const ttl = await redis.ttl(key);
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(300);

    // ...and an entry that reaches it is gone.
    await redis.expire(key, 1);
    await vi.waitFor(async () => expect(await redis.exists(key)).toBe(0), { timeout: 3000, interval: 200 });
    await listUsers().expect(200);

    expect(roleKeysLookup).toHaveBeenCalledTimes(2);
  });

  it('resolves from PostgreSQL and answers normally when Redis fails (AC9)', async () => {
    vi.spyOn(redis, 'get').mockRejectedValue(new Error('connect ECONNREFUSED 10.0.0.6:6379'));
    vi.spyOn(redis, 'set').mockRejectedValue(new Error('connect ECONNREFUSED 10.0.0.6:6379'));

    await listUsers().expect(200);
    await listUsers().expect(200);

    expect(roleKeysLookup).toHaveBeenCalledTimes(2);
  });

  it('does not keep a blocked user alive through the cache', async () => {
    await listUsers().expect(200);
    await dataSource.query('UPDATE "users" SET "isState" = false WHERE "id" = $1', [adminId]);

    // The JWT strategy checks the account on every request, before any cached permission is read.
    await listUsers().expect(401);
  });
});
