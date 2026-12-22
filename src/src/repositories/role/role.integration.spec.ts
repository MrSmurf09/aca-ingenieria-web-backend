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
import * as USER_ENDPOINTS from '../user/constants/user.endpoints.json';
import * as ROLE_ENDPOINTS from './constants/role.endpoints.json';

const base64 = (value: string) => Buffer.from(value).toString('base64');
const authUrl = (route: string) => `/api/v1/${AUTH_ENDPOINTS.CONTROLLER_PATH}/${route}`;
const roleUrl = (route: string, id?: number) =>
  `/api/v1/${ROLE_ENDPOINTS.CONTROLLER_PATH}/${route.replace(':id', String(id))}`;
const listUsersUrl = `/api/v1/${USER_ENDPOINTS.CONTROLLER_PATH}/${USER_ENDPOINTS.LIST_USERS}`;

interface RoleItem {
  id: number;
  key: string;
  label: string;
  permissionIds: number[];
}

describe('Role catalog (integration)', () => {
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

  const getRoles = async (): Promise<RoleItem[]> => {
    const response = await request(server())
      .get(roleUrl(ROLE_ENDPOINTS.GET_ALL))
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    return response.body as RoleItem[];
  };

  const roleByKey = async (key: string): Promise<RoleItem> => (await getRoles()).find((role) => role.key === key)!;

  const assignPermissions = (roleId: number, permissionIds: unknown[]) =>
    request(server())
      .put(roleUrl(ROLE_ENDPOINTS.ASSIGN_PERMISSIONS, roleId))
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ permissionIds });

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

  describe('GET /role/get-all', () => {
    it('lists the roles with their permission ids', async () => {
      const member = await roleByKey('member');

      expect(member.permissionIds).toEqual([await permissionIdOf(dataSource, 'HOME.VIEW')]);
      expect((await roleByKey('admin')).permissionIds).toHaveLength(31);
    });

    it('answers 403 to a member', async () => {
      await request(server())
        .get(roleUrl(ROLE_ENDPOINTS.GET_ALL))
        .set('Authorization', `Bearer ${memberToken}`)
        .expect(403);
    });
  });

  describe('POST /role/create', () => {
    it('creates a role without permissions and rejects a duplicated key', async () => {
      await request(server())
        .post(roleUrl(ROLE_ENDPOINTS.CREATE))
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ key: 'auditor', label: 'Auditor' })
        .expect(201);
      expect((await roleByKey('auditor')).permissionIds).toEqual([]);

      const response = await request(server())
        .post(roleUrl(ROLE_ENDPOINTS.CREATE))
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ key: 'auditor', label: 'Auditor again' })
        .expect(409);
      expect(response.body).toMatchObject({ errorCode: 'ROLE-001' });
    });
  });

  describe('PUT /role/update/:id', () => {
    it('updates the label', async () => {
      const member = await roleByKey('member');

      await request(server())
        .put(roleUrl(ROLE_ENDPOINTS.UPDATE, member.id))
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ label: 'Collaborator' })
        .expect(200);

      expect((await roleByKey('member')).label).toBe('Collaborator');
    });

    // Regression: the body was typed `Omit<UpdateRoleDto, 'id'>` (erased to Object at runtime), so the
    // ValidationPipe skipped it and the catalog key, fixed once created, could be renamed.
    it('never changes the key', async () => {
      const member = await roleByKey('member');

      await request(server())
        .put(roleUrl(ROLE_ENDPOINTS.UPDATE, member.id))
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ key: 'admin2' })
        .expect(400);

      expect((await roleByKey('member')).id).toBe(member.id);
    });

    it('answers 404 for an unknown role', async () => {
      const response = await request(server())
        .put(roleUrl(ROLE_ENDPOINTS.UPDATE, 999_999))
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ label: 'Nothing' })
        .expect(404);

      expect(response.body).toMatchObject({ errorCode: 'ROLE-002' });
    });
  });

  describe('PUT /role/:id/permissions', () => {
    it('replaces the whole permission set and the guard applies it at once', async () => {
      const member = await roleByKey('member');
      const usersView = await permissionIdOf(dataSource, 'USERS_ADMINISTRATION.VIEW');
      await request(server()).get(listUsersUrl).set('Authorization', `Bearer ${memberToken}`).expect(403);

      await assignPermissions(member.id, [usersView]).expect(200);

      expect((await roleByKey('member')).permissionIds).toEqual([usersView]);
      await request(server()).get(listUsersUrl).set('Authorization', `Bearer ${memberToken}`).expect(200);
    });

    it('accepts an empty set', async () => {
      const member = await roleByKey('member');

      await assignPermissions(member.id, []).expect(200);

      expect((await roleByKey('member')).permissionIds).toEqual([]);
    });

    it('rejects an unknown permission and keeps the previous set', async () => {
      const member = await roleByKey('member');

      const response = await assignPermissions(member.id, [999_999]).expect(400);

      expect(response.body).toMatchObject({ errorCode: 'ROLE-003' });
      expect((await roleByKey('member')).permissionIds).toEqual(member.permissionIds);
    });

    it('rejects repeated or non-numeric ids', async () => {
      const member = await roleByKey('member');
      const homeView = await permissionIdOf(dataSource, 'HOME.VIEW');

      await assignPermissions(member.id, [homeView, homeView]).expect(400);
      await assignPermissions(member.id, ['abc']).expect(400);
    });

    it('answers 404 for an unknown role', async () => {
      await assignPermissions(999_999, []).expect(404);
    });
  });
});
