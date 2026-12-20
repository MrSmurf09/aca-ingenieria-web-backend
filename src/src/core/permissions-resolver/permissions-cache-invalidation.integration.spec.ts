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
  insertOverride,
  insertUser,
  permissionIdOf,
  resetDatabase,
  seedCatalog,
  setUserRole,
} from '../../testing/create-test-app';

// constants
import { REDIS_CLIENT } from '../../common/constants/global/redis.constants';
import * as AUTH_ENDPOINTS from '../authentication/constants/authentication.endpoints.json';
import * as RESOLVER_ENDPOINTS from './constants/permissions-resolver.endpoints.json';
import * as ADMIN_ENDPOINTS from '../permissions-administration/constants/permissions-administration.endpoints.json';
import * as ROLE_ENDPOINTS from '../../repositories/role/constants/role.endpoints.json';
import * as WORKSPACE_ENDPOINTS from '../../repositories/workspace/constants/workspace.endpoints.json';
import * as ACTION_ENDPOINTS from '../../repositories/action/constants/action.endpoints.json';
import * as PERMISSION_ENDPOINTS from '../../repositories/permission/constants/permission.endpoints.json';

const base64 = (value: string) => Buffer.from(value).toString('base64');
const authUrl = (route: string) => `/api/v1/${AUTH_ENDPOINTS.CONTROLLER_PATH}/${route}`;
const meUrl = `/api/v1/${RESOLVER_ENDPOINTS.CONTROLLER_PATH}/${RESOLVER_ENDPOINTS.ME}`;
const url = (controller: string, route: string, id?: number) =>
  `/api/v1/${controller}/${route.replace(':userId', String(id)).replace(':id', String(id))}`;
const cacheKey = (userId: number) => `permissions:user:${userId}`;

// One test per write path that can change what a user may do (AC7): after the write, the very next request of an
// already cached user sees it, with no wait for the TTL and no new login.
describe('Permissions cache invalidation (integration)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let redis: Redis;
  let resetRateLimits: () => void;
  let adminToken: string;
  let adminId: number;
  let member: { id: number; token: string };

  const server = () => app.getHttpServer() as App;

  const loginToken = async (email: string): Promise<string> => {
    const response = await request(server())
      .post(authUrl(AUTH_ENDPOINTS.LOGIN))
      .set('credential-auth', base64(TEST_PASSWORD))
      .send({ email })
      .expect(201);
    return (response.body as { token: string }).token;
  };

  const keysOf = async (token: string): Promise<string[]> => {
    const response = await request(server()).get(meUrl).set('Authorization', `Bearer ${token}`).expect(200);
    return (response.body as { permissionKeys: string[] }).permissionKeys;
  };

  const idOf = async (table: 'workspace' | 'action' | 'role', key: string): Promise<number> => {
    const rows = await dataSource.query<{ id: number }[]>(`SELECT "id" FROM "${table}" WHERE "key" = $1`, [key]);
    return rows[0].id;
  };

  const asAdmin = (method: 'put' | 'delete' | 'post', path: string) =>
    request(server())[method](path).set('Authorization', `Bearer ${adminToken}`);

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
    const admin = await insertUser(dataSource, { email: 'admin@example.com' });
    adminId = admin.id;
    await setUserRole(dataSource, admin.id, 'admin');
    adminToken = await loginToken(admin.email);

    const user = await insertUser(dataSource, { email: 'member@example.com' });
    await setUserRole(dataSource, user.id, 'member');
    member = { id: user.id, token: await loginToken(user.email) };
  });

  // Caches the member's entry and proves it is there, so the test shows the write removed it.
  const warmMemberCache = async (): Promise<string[]> => {
    const keys = await keysOf(member.token);
    expect(await redis.exists(cacheKey(member.id))).toBe(1);
    return keys;
  };

  it('a role-permission change reaches the users of that role and only them', async () => {
    expect(await warmMemberCache()).toEqual(['HOME.VIEW']);
    await keysOf(adminToken);
    const roleId = await idOf('role', 'member');
    const permissionIds = [
      await permissionIdOf(dataSource, 'HOME.VIEW'),
      await permissionIdOf(dataSource, 'USERS_ADMINISTRATION.VIEW'),
    ];

    await asAdmin('put', url(ROLE_ENDPOINTS.CONTROLLER_PATH, ROLE_ENDPOINTS.ASSIGN_PERMISSIONS, roleId))
      .send({ permissionIds })
      .expect(200);

    expect((await keysOf(member.token)).sort()).toEqual(['HOME.VIEW', 'USERS_ADMINISTRATION.VIEW']);
    // The admin's entry belongs to another role: it was not dropped.
    expect(await redis.exists(cacheKey(adminId))).toBe(1);
  });

  it('an override change reaches that user', async () => {
    await warmMemberCache();

    await asAdmin('put', url(ADMIN_ENDPOINTS.CONTROLLER_PATH, ADMIN_ENDPOINTS.ASSIGN_USER_PERMISSIONS, member.id))
      .send({
        roleId: await idOf('role', 'member'),
        overrides: [{ permissionId: await permissionIdOf(dataSource, 'USERS_ADMINISTRATION.VIEW'), effect: 'grant' }],
      })
      .expect(200);

    expect((await keysOf(member.token)).sort()).toEqual(['HOME.VIEW', 'USERS_ADMINISTRATION.VIEW']);
  });

  it('a role assignment reaches that user', async () => {
    await warmMemberCache();

    await asAdmin('put', url(ADMIN_ENDPOINTS.CONTROLLER_PATH, ADMIN_ENDPOINTS.ASSIGN_USER_PERMISSIONS, member.id))
      .send({ roleId: await idOf('role', 'admin'), overrides: [] })
      .expect(200);

    expect(await keysOf(member.token)).toContain('PERMISSIONS_ADMINISTRATION.MANAGE');
  });

  it('deactivating a workspace reaches every user', async () => {
    await warmMemberCache();

    await asAdmin(
      'delete',
      url(WORKSPACE_ENDPOINTS.CONTROLLER_PATH, WORKSPACE_ENDPOINTS.REMOVE, await idOf('workspace', 'HOME'))
    ).expect(200);

    expect(await keysOf(member.token)).toEqual([]);
  });

  it('updating a workspace reaches every user', async () => {
    await warmMemberCache();

    await asAdmin(
      'put',
      url(WORKSPACE_ENDPOINTS.CONTROLLER_PATH, WORKSPACE_ENDPOINTS.UPDATE, await idOf('workspace', 'HOME'))
    )
      .send({ isActive: false })
      .expect(200);

    expect(await keysOf(member.token)).toEqual([]);
  });

  it('deactivating an action reaches every user', async () => {
    await insertOverride(dataSource, member.id, 'PERMISSIONS_ADMINISTRATION.MANAGE', 'grant');
    expect(await warmMemberCache()).toContain('PERMISSIONS_ADMINISTRATION.MANAGE');

    await asAdmin(
      'delete',
      url(ACTION_ENDPOINTS.CONTROLLER_PATH, ACTION_ENDPOINTS.REMOVE, await idOf('action', 'MANAGE'))
    ).expect(200);

    expect(await keysOf(member.token)).not.toContain('PERMISSIONS_ADMINISTRATION.MANAGE');
  });

  it('removing a permission reaches every user', async () => {
    await warmMemberCache();

    await asAdmin(
      'delete',
      url(
        PERMISSION_ENDPOINTS.CONTROLLER_PATH,
        PERMISSION_ENDPOINTS.REMOVE,
        await permissionIdOf(dataSource, 'HOME.VIEW')
      )
    ).expect(200);

    expect(await keysOf(member.token)).toEqual([]);
  });

  it('creating a permission back (reactivating it) reaches every user', async () => {
    const homeView = await permissionIdOf(dataSource, 'HOME.VIEW');
    await asAdmin('delete', url(PERMISSION_ENDPOINTS.CONTROLLER_PATH, PERMISSION_ENDPOINTS.REMOVE, homeView)).expect(
      200
    );
    expect(await keysOf(member.token)).toEqual([]);
    const [workspaceId, actionId] = [await idOf('workspace', 'HOME'), await idOf('action', 'VIEW')];

    await asAdmin('post', `/api/v1/${PERMISSION_ENDPOINTS.CONTROLLER_PATH}/${PERMISSION_ENDPOINTS.CREATE}`)
      .send({ workspaceId, actionId })
      .expect(201);

    expect(await keysOf(member.token)).toEqual(['HOME.VIEW']);
  });
});
