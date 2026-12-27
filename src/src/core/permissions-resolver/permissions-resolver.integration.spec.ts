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
import * as USER_ENDPOINTS from '../../repositories/user/constants/user.endpoints.json';
import * as RESOLVER_ENDPOINTS from './constants/permissions-resolver.endpoints.json';

const base64 = (value: string) => Buffer.from(value).toString('base64');
const authUrl = (route: string) => `/api/v1/${AUTH_ENDPOINTS.CONTROLLER_PATH}/${route}`;
const meUrl = `/api/v1/${RESOLVER_ENDPOINTS.CONTROLLER_PATH}/${RESOLVER_ENDPOINTS.ME}`;
// Any route behind @RequirePermission works to exercise the guard; this one needs USERS_ADMINISTRATION.VIEW.
const listUsersUrl = `/api/v1/${USER_ENDPOINTS.CONTROLLER_PATH}/${USER_ENDPOINTS.LIST_USERS}`;

const ADMIN_KEYS = [
  'INCIDENTS.VIEW',
  'INCIDENTS.CREATE',
  'INCIDENTS.EDIT',
  'INCIDENTS.DELETE',
  'INCIDENTS.MANAGE',
  'COMMON_AREAS.VIEW',
  'COMMON_AREAS.CREATE',
  'COMMON_AREAS.EDIT',
  'COMMON_AREAS.DELETE',
  'RESERVATIONS.VIEW',
  'RESERVATIONS.CREATE',
  'RESERVATIONS.EDIT',
  'RESERVATIONS.DELETE',
  'RESERVATIONS.MANAGE',
  'VISITS.VIEW',
  'VISITS.CREATE',
  'VISITS.EDIT',
  'VISITS.DELETE',
  'VISITS.MANAGE',
  'APARTMENTS.CREATE',
  'APARTMENTS.DELETE',
  'APARTMENTS.EDIT',
  'APARTMENTS.VIEW',
  'HOME.VIEW',
  'USERS_ADMINISTRATION.VIEW',
  'USERS_ADMINISTRATION.CREATE',
  'USERS_ADMINISTRATION.EDIT',
  'USERS_ADMINISTRATION.DELETE',
  'PERMISSIONS_ADMINISTRATION.VIEW',
  'PERMISSIONS_ADMINISTRATION.MANAGE',
  'FILES_ADMINISTRATION.MANAGE',
  'LOGS_ADMINISTRATION.VIEW',
];

describe('Permissions resolver and guard (integration)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let resetRateLimits: () => void;

  const server = () => app.getHttpServer() as App;

  const tokenFor = async (email: string): Promise<string> => {
    const response = await request(server())
      .post(authUrl(AUTH_ENDPOINTS.LOGIN))
      .set('credential-auth', base64(TEST_PASSWORD))
      .send({ email });
    expect(response.status).toBe(201);
    return (response.body as { token: string }).token;
  };

  const myPermissionKeys = async (token: string): Promise<string[]> => {
    const response = await request(server()).get(meUrl).set('Authorization', `Bearer ${token}`).expect(200);
    return (response.body as { permissionKeys: string[] }).permissionKeys;
  };

  // A user with the given role (or none), already signed in.
  const signedInUser = async (roleKey: string | null) => {
    const user = await insertUser(dataSource);
    if (roleKey) await setUserRole(dataSource, user.id, roleKey);
    return { ...user, token: await tokenFor(user.email) };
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
  });

  describe('GET /permissions-resolver/me', () => {
    it('returns every permission of the admin role', async () => {
      const { token } = await signedInUser('admin');

      expect((await myPermissionKeys(token)).sort()).toEqual([...ADMIN_KEYS].sort());
    });

    it('returns only HOME.VIEW for the member role', async () => {
      const { token } = await signedInUser('member');

      expect(await myPermissionKeys(token)).toEqual(['HOME.VIEW']);
    });

    it('returns nothing for a user without a role', async () => {
      const { token } = await signedInUser(null);

      expect(await myPermissionKeys(token)).toEqual([]);
    });

    it('adds a grant override on top of the role', async () => {
      const { id, token } = await signedInUser('member');
      await insertOverride(dataSource, id, 'USERS_ADMINISTRATION.VIEW', 'grant');

      expect((await myPermissionKeys(token)).sort()).toEqual(['HOME.VIEW', 'USERS_ADMINISTRATION.VIEW']);
    });

    it('removes a permission of the role with a revoke override', async () => {
      const { id, token } = await signedInUser('admin');
      await insertOverride(dataSource, id, 'PERMISSIONS_ADMINISTRATION.MANAGE', 'revoke');

      const keys = await myPermissionKeys(token);
      expect(keys).not.toContain('PERMISSIONS_ADMINISTRATION.MANAGE');
      expect(keys).toHaveLength(ADMIN_KEYS.length - 1);
    });

    it('needs an access token', async () => {
      await request(server()).get(meUrl).expect(401);
    });

    // Regression: catalog removals are soft deletes (isActive = false) and the resolver used to ignore the
    // flag, so a removed permission, workspace or action kept granting access.
    describe('ignores what the catalog deactivated', () => {
      it('an inactive workspace', async () => {
        const { token } = await signedInUser('admin');
        await dataSource.query('UPDATE "workspace" SET "isActive" = false WHERE "key" = $1', ['USERS_ADMINISTRATION']);

        const keys = await myPermissionKeys(token);
        expect(keys.filter((key) => key.startsWith('USERS_ADMINISTRATION.'))).toEqual([]);
        expect(keys).toContain('HOME.VIEW');
      });

      it('an inactive action', async () => {
        const { token } = await signedInUser('admin');
        await dataSource.query('UPDATE "action" SET "isActive" = false WHERE "key" = $1', ['VIEW']);

        expect((await myPermissionKeys(token)).filter((key) => key.endsWith('.VIEW'))).toEqual([]);
      });

      it('a grant override on an inactive permission', async () => {
        const { id, token } = await signedInUser('member');
        await insertOverride(dataSource, id, 'USERS_ADMINISTRATION.VIEW', 'grant');
        await dataSource.query('UPDATE "permission" SET "isActive" = false WHERE "id" = $1', [
          await permissionIdOf(dataSource, 'USERS_ADMINISTRATION.VIEW'),
        ]);

        expect(await myPermissionKeys(token)).toEqual(['HOME.VIEW']);
        await request(server()).get(listUsersUrl).set('Authorization', `Bearer ${token}`).expect(403);
      });
    });
  });

  describe('@RequirePermission guard', () => {
    it('lets a user through when the role grants the permission', async () => {
      const { token } = await signedInUser('admin');

      await request(server()).get(listUsersUrl).set('Authorization', `Bearer ${token}`).expect(200);
    });

    it('answers 403 when the role lacks the permission', async () => {
      const { token } = await signedInUser('member');

      await request(server()).get(listUsersUrl).set('Authorization', `Bearer ${token}`).expect(403);
    });

    it('answers 403 to a user without a role', async () => {
      const { token } = await signedInUser(null);

      await request(server()).get(listUsersUrl).set('Authorization', `Bearer ${token}`).expect(403);
    });

    it('honors a grant override', async () => {
      const { id, token } = await signedInUser('member');
      await insertOverride(dataSource, id, 'USERS_ADMINISTRATION.VIEW', 'grant');

      await request(server()).get(listUsersUrl).set('Authorization', `Bearer ${token}`).expect(200);
    });

    it('honors a revoke override over the role', async () => {
      const { id, token } = await signedInUser('admin');
      await insertOverride(dataSource, id, 'USERS_ADMINISTRATION.VIEW', 'revoke');

      await request(server()).get(listUsersUrl).set('Authorization', `Bearer ${token}`).expect(403);
    });

    it('resolves the permissions on every request (a role change applies without a new token)', async () => {
      const { id, token } = await signedInUser('admin');
      await request(server()).get(listUsersUrl).set('Authorization', `Bearer ${token}`).expect(200);

      await setUserRole(dataSource, id, 'member');

      await request(server()).get(listUsersUrl).set('Authorization', `Bearer ${token}`).expect(403);
    });

    it('answers 401 without an access token', async () => {
      await request(server()).get(listUsersUrl).expect(401);
    });
  });

  describe('GET /authentication/validate-session', () => {
    it('accepts a valid access token', async () => {
      const { token } = await signedInUser('member');

      await request(server())
        .get(authUrl(AUTH_ENDPOINTS.VALIDATE_SESSION))
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
    });

    it('rejects a missing or forged token', async () => {
      await request(server()).get(authUrl(AUTH_ENDPOINTS.VALIDATE_SESSION)).expect(401);
      await request(server())
        .get(authUrl(AUTH_ENDPOINTS.VALIDATE_SESSION))
        .set('Authorization', 'Bearer not-a-token')
        .expect(401);
    });
  });
});
