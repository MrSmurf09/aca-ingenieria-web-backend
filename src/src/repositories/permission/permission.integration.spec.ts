// libraries
import request from 'supertest';
import type { App } from 'supertest/types';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';

// testing
import {
  TEST_PASSWORD,
  createTestApp,
  insertUser,
  permissionIdOf,
  resetDatabase,
  seedCatalog,
  setUserRole,
} from '../../testing/create-test-app';

// constant
import * as AUTH_ENDPOINTS from '../../core/authentication/constants/authentication.endpoints.json';
import * as PERMISSION_ENDPOINTS from './constants/permission.endpoints.json';

const base64 = (value: string) => Buffer.from(value).toString('base64');
const authUrl = (route: string) => `/api/v1/${AUTH_ENDPOINTS.CONTROLLER_PATH}/${route}`;
const permissionUrl = (route: string, id?: number) =>
  `/api/v1/${PERMISSION_ENDPOINTS.CONTROLLER_PATH}/${route.replace(':id', String(id))}`;

interface PermissionItem {
  id: number;
  workspaceId: number;
  actionId: number;
  workspace: { key: string };
  action: { key: string };
}

describe('Permission catalog (integration)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let resetRateLimits: () => void;
  let adminToken: string;
  let memberToken: string;

  const server = () => app.getHttpServer() as App;

  const tokenFor = async (email: string): Promise<string> => {
    const response = await request(server())
      .post(authUrl(AUTH_ENDPOINTS.LOGIN))
      .set('credential-auth', base64(TEST_PASSWORD))
      .send({ email });
    expect(response.status).toBe(201);
    return (response.body as { token: string }).token;
  };

  const idOf = async (table: 'workspace' | 'action', key: string): Promise<number> => {
    const [row] = await dataSource.query<{ id: number }[]>(`SELECT "id" FROM "${table}" WHERE "key" = $1`, [key]);
    return row.id;
  };

  const create = (body: Record<string, unknown>, token = adminToken) =>
    request(server())
      .post(permissionUrl(PERMISSION_ENDPOINTS.CREATE))
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  beforeAll(async () => {
    ({ app, dataSource, resetRateLimits } = await createTestApp());
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
    await seedCatalog(dataSource);
    resetRateLimits();

    const admin = await insertUser(dataSource, { email: 'admin@example.com' });
    await setUserRole(dataSource, admin.id, 'admin');
    const member = await insertUser(dataSource, { email: 'member@example.com' });
    await setUserRole(dataSource, member.id, 'member');
    adminToken = await tokenFor(admin.email);
    memberToken = await tokenFor(member.email);
  });

  describe('GET /permission/get-all', () => {
    it('lists the permissions with their workspace and action', async () => {
      const response = await request(server())
        .get(permissionUrl(PERMISSION_ENDPOINTS.GET_ALL))
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      const keys = (response.body as PermissionItem[]).map((item) => `${item.workspace.key}.${item.action.key}`);
      expect(keys).toHaveLength(32);
      expect(keys).toContain('USERS_ADMINISTRATION.EDIT');
      expect(keys).toContain('USERS_ADMINISTRATION.DELETE');
    });

    it('answers 403 to a member', async () => {
      await request(server())
        .get(permissionUrl(PERMISSION_ENDPOINTS.GET_ALL))
        .set('Authorization', `Bearer ${memberToken}`)
        .expect(403);
    });
  });

  describe('POST /permission/create', () => {
    it('creates a new workspace/action pair', async () => {
      await create({
        workspaceId: await idOf('workspace', 'HOME'),
        actionId: await idOf('action', 'EDIT'),
      }).expect(201);

      expect(await permissionIdOf(dataSource, 'HOME.EDIT')).toEqual(expect.any(Number));
    });

    it('rejects a pair that already exists', async () => {
      const response = await create({
        workspaceId: await idOf('workspace', 'HOME'),
        actionId: await idOf('action', 'VIEW'),
      }).expect(409);

      expect(response.body).toMatchObject({ errorCode: 'PERMISSION-001' });
    });

    // Flow 24 (G1): the catalog matrix unchecks a cell with a soft delete and checks it again with create.
    it('reactivates a removed pair with the same id, so the role grants on it come back', async () => {
      const id = await permissionIdOf(dataSource, 'USERS_ADMINISTRATION.VIEW');
      await request(server())
        .delete(permissionUrl(PERMISSION_ENDPOINTS.REMOVE, id))
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      const response = await create({
        workspaceId: await idOf('workspace', 'USERS_ADMINISTRATION'),
        actionId: await idOf('action', 'VIEW'),
      }).expect(201);

      expect(response.body).toMatchObject({ id, isActive: true });
      const grants = await dataSource.query<unknown[]>(
        'SELECT 1 FROM "role_permission" rp JOIN "role" r ON r."id" = rp."roleId" WHERE r."key" = $1 AND rp."permissionId" = $2',
        ['admin', id]
      );
      expect(grants).toHaveLength(1);
    });

    it('rejects an unknown workspace or action', async () => {
      const response = await create({ workspaceId: 999_999, actionId: await idOf('action', 'VIEW') }).expect(400);

      expect(response.body).toMatchObject({ errorCode: 'PERMISSION-002' });
    });

    it('answers 403 to a member', async () => {
      await create(
        { workspaceId: await idOf('workspace', 'HOME'), actionId: await idOf('action', 'EDIT') },
        memberToken
      ).expect(403);
    });
  });

  describe('DELETE /permission/remove/:id', () => {
    it('soft deletes the permission', async () => {
      const id = await permissionIdOf(dataSource, 'HOME.VIEW');

      await request(server())
        .delete(permissionUrl(PERMISSION_ENDPOINTS.REMOVE, id))
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      const [row] = await dataSource.query<{ isActive: boolean }[]>(
        'SELECT "isActive" FROM "permission" WHERE "id" = $1',
        [id]
      );
      expect(row.isActive).toBe(false);
    });

    it('a removed permission no longer grants access', async () => {
      const id = await permissionIdOf(dataSource, 'PERMISSIONS_ADMINISTRATION.VIEW');

      await request(server())
        .delete(permissionUrl(PERMISSION_ENDPOINTS.REMOVE, id))
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      await request(server())
        .get(permissionUrl(PERMISSION_ENDPOINTS.GET_ALL))
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(403);
    });

    it('answers 404 for an unknown permission', async () => {
      const response = await request(server())
        .delete(permissionUrl(PERMISSION_ENDPOINTS.REMOVE, 999_999))
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(404);

      expect(response.body).toMatchObject({ errorCode: 'PERMISSION-003' });
    });
  });
});
