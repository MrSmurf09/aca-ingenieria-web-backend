// libraries
import request from 'supertest';
import type { App } from 'supertest/types';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';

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

// constant
import * as AUTH_ENDPOINTS from '../authentication/constants/authentication.endpoints.json';
import * as ADMIN_ENDPOINTS from './constants/permissions-administration.endpoints.json';
import * as ADMIN_AUDIT from './constants/permissions-administration.audit.json';

const base64 = (value: string) => Buffer.from(value).toString('base64');
const authUrl = (route: string) => `/api/v1/${AUTH_ENDPOINTS.CONTROLLER_PATH}/${route}`;
const treeUrl = `/api/v1/${ADMIN_ENDPOINTS.CONTROLLER_PATH}/${ADMIN_ENDPOINTS.WORKSPACE_TREE}`;
const userPermissionsUrl = (userId: number) =>
  `/api/v1/${ADMIN_ENDPOINTS.CONTROLLER_PATH}/${ADMIN_ENDPOINTS.GET_USER_PERMISSIONS.replace(':userId', String(userId))}`;

interface TreeNode {
  key: string;
  permissions: { permissionId: number; actionKey: string; actionLabel: string }[];
  children: TreeNode[];
}

interface UserPermissions {
  roleId: number | null;
  roleKey: string | null;
  effectivePermissionIds: number[];
  overrides: { permissionId: number; effect: 'grant' | 'revoke' }[];
}

describe('Permissions administration (integration)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let resetRateLimits: () => void;
  let adminToken: string;
  let memberToken: string;
  let targetId: number;

  const server = () => app.getHttpServer() as App;

  const tokenFor = async (email: string): Promise<string> => {
    const response = await request(server())
      .post(authUrl(AUTH_ENDPOINTS.LOGIN))
      .set('credential-auth', base64(TEST_PASSWORD))
      .send({ email });
    expect(response.status).toBe(201);
    return (response.body as { token: string }).token;
  };

  const roleIdOf = async (roleKey: string): Promise<number> => {
    const [row] = await dataSource.query<{ id: number }[]>('SELECT "id" FROM "role" WHERE "key" = $1', [roleKey]);
    return row.id;
  };

  const getPermissions = async (userId: number): Promise<UserPermissions> => {
    const response = await request(server())
      .get(userPermissionsUrl(userId))
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    return response.body as UserPermissions;
  };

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
    const target = await insertUser(dataSource, { email: 'target@example.com' });
    await setUserRole(dataSource, target.id, 'member');

    adminToken = await tokenFor(admin.email);
    memberToken = await tokenFor(member.email);
    targetId = target.id;
  });

  describe('GET /permissions-administration/workspace-tree', () => {
    it('returns every workspace with its grantable permissions', async () => {
      const response = await request(server()).get(treeUrl).set('Authorization', `Bearer ${adminToken}`).expect(200);

      const tree = response.body as TreeNode[];
      expect(tree.map((node) => node.key)).toEqual([
        'HOME',
        'USERS_ADMINISTRATION',
        'APARTMENTS',
        'PERMISSIONS_ADMINISTRATION',
        'VISITS',
        'FILES_ADMINISTRATION',
        'RESERVATIONS',
        'COMMON_AREAS',
        'INCIDENTS',
        'LOGS_ADMINISTRATION',
      ]);
      const users = tree.find((node) => node.key === 'USERS_ADMINISTRATION')!;
      expect(users.permissions.map((permission) => permission.actionKey).sort()).toEqual([
        'CREATE',
        'DELETE',
        'EDIT',
        'VIEW',
      ]);
      expect(users.permissions[0]).toEqual({
        permissionId: expect.any(Number) as number,
        actionKey: expect.any(String) as string,
        actionLabel: expect.any(String) as string,
      });
    });

    it('answers 403 to a member', async () => {
      await request(server()).get(treeUrl).set('Authorization', `Bearer ${memberToken}`).expect(403);
    });
  });

  describe('GET /permissions-administration/users/:userId', () => {
    it("returns the user's role, overrides and effective permissions", async () => {
      await insertOverride(dataSource, targetId, 'USERS_ADMINISTRATION.VIEW', 'grant');
      await insertOverride(dataSource, targetId, 'HOME.VIEW', 'revoke');
      const usersView = await permissionIdOf(dataSource, 'USERS_ADMINISTRATION.VIEW');
      const homeView = await permissionIdOf(dataSource, 'HOME.VIEW');

      const permissions = await getPermissions(targetId);

      expect(permissions).toEqual({
        roleId: await roleIdOf('member'),
        roleKey: 'member',
        effectivePermissionIds: [usersView],
        overrides: expect.arrayContaining([
          { permissionId: usersView, effect: 'grant' },
          { permissionId: homeView, effect: 'revoke' },
        ]) as UserPermissions['overrides'],
      });
    });

    it('leaves inactive permissions out of the effective set but still lists their overrides', async () => {
      await insertOverride(dataSource, targetId, 'USERS_ADMINISTRATION.VIEW', 'grant');
      const usersView = await permissionIdOf(dataSource, 'USERS_ADMINISTRATION.VIEW');
      const homeView = await permissionIdOf(dataSource, 'HOME.VIEW');
      await dataSource.query('UPDATE "permission" SET "isActive" = false WHERE "id" = ANY($1)', [
        [usersView, homeView],
      ]);

      const permissions = await getPermissions(targetId);

      expect(permissions.effectivePermissionIds).toEqual([]);
      expect(permissions.overrides).toEqual([{ permissionId: usersView, effect: 'grant' }]);
    });

    it('answers 404 for an unknown user', async () => {
      const response = await request(server())
        .get(userPermissionsUrl(999_999))
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(404);

      expect(response.body).toMatchObject({ errorCode: 'PERMISSIONS-ADMIN-001' });
    });

    it('answers 403 to a member', async () => {
      await request(server())
        .get(userPermissionsUrl(targetId))
        .set('Authorization', `Bearer ${memberToken}`)
        .expect(403);
    });
  });

  describe('PUT /permissions-administration/users/:userId', () => {
    it('replaces the role and the whole override set', async () => {
      await insertOverride(dataSource, targetId, 'HOME.VIEW', 'revoke');
      const adminRoleId = await roleIdOf('admin');
      const manage = await permissionIdOf(dataSource, 'PERMISSIONS_ADMINISTRATION.MANAGE');

      await request(server())
        .put(userPermissionsUrl(targetId))
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ roleId: adminRoleId, overrides: [{ permissionId: manage, effect: 'revoke' }] })
        .expect(200);

      const permissions = await getPermissions(targetId);
      expect(permissions.roleKey).toBe('admin');
      expect(permissions.overrides).toEqual([{ permissionId: manage, effect: 'revoke' }]);
      expect(permissions.effectivePermissionIds).toHaveLength(31);
      expect(permissions.effectivePermissionIds).not.toContain(manage);
    });

    it('records the change in the audit log', async () => {
      await request(server())
        .put(userPermissionsUrl(targetId))
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ roleId: await roleIdOf('admin'), overrides: [] })
        .expect(200);

      // The audit interceptor writes without blocking the response.
      await vi.waitFor(async () => {
        const rows = await dataSource.query<{ module: string; status: string }[]>(
          'SELECT "module", "status" FROM "log" WHERE "action" = $1',
          [ADMIN_AUDIT.ASSIGN_USER_PERMISSIONS]
        );
        expect(rows).toEqual([{ module: ADMIN_AUDIT.MODULE, status: expect.any(String) as string }]);
      });
    });

    it('rejects an unknown role', async () => {
      const response = await request(server())
        .put(userPermissionsUrl(targetId))
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ roleId: 999_999, overrides: [] })
        .expect(400);

      expect(response.body).toMatchObject({ errorCode: 'PERMISSIONS-ADMIN-002' });
    });

    it('rejects an unknown permission and leaves the role untouched (one transaction)', async () => {
      await request(server())
        .put(userPermissionsUrl(targetId))
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ roleId: await roleIdOf('admin'), overrides: [{ permissionId: 999_999, effect: 'grant' }] })
        .expect(400);

      expect((await getPermissions(targetId)).roleKey).toBe('member');
    });

    it('rejects a malformed override', async () => {
      await request(server())
        .put(userPermissionsUrl(targetId))
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ roleId: await roleIdOf('admin'), overrides: [{ permissionId: 1, effect: 'allow' }] })
        .expect(400);
    });

    it('answers 404 for an unknown user', async () => {
      await request(server())
        .put(userPermissionsUrl(999_999))
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ roleId: await roleIdOf('admin'), overrides: [] })
        .expect(404);
    });

    it('answers 403 to a member, even to promote themselves', async () => {
      await request(server())
        .put(userPermissionsUrl(targetId))
        .set('Authorization', `Bearer ${memberToken}`)
        .send({ roleId: await roleIdOf('admin'), overrides: [] })
        .expect(403);

      expect((await getPermissions(targetId)).roleKey).toBe('member');
    });
  });
});
