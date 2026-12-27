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
  resetDatabase,
  seedCatalog,
  setUserRole,
} from '../../testing/create-test-app';

// constant
import * as AUTH_ENDPOINTS from '../../core/authentication/constants/authentication.endpoints.json';
import * as WORKSPACE_ENDPOINTS from './constants/workspace.endpoints.json';

const base64 = (value: string) => Buffer.from(value).toString('base64');
const authUrl = (route: string) => `/api/v1/${AUTH_ENDPOINTS.CONTROLLER_PATH}/${route}`;
const workspaceUrl = (route: string, id?: number) =>
  `/api/v1/${WORKSPACE_ENDPOINTS.CONTROLLER_PATH}/${route.replace(':id', String(id))}`;

interface TreeNode {
  id: number;
  key: string;
  children: TreeNode[];
}

describe('Workspace catalog (integration)', () => {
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

  const getTree = async (): Promise<TreeNode[]> => {
    const response = await request(server())
      .get(workspaceUrl(WORKSPACE_ENDPOINTS.GET_TREE))
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(200);
    return response.body as TreeNode[];
  };

  const create = (body: Record<string, unknown>, token = adminToken) =>
    request(server()).post(workspaceUrl(WORKSPACE_ENDPOINTS.CREATE)).set('Authorization', `Bearer ${token}`).send(body);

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

  describe('GET /workspace/get-tree', () => {
    it('is open to any signed-in user and sorted by sortOrder', async () => {
      expect((await getTree()).map((node) => node.key)).toEqual([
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
    });

    it('nests children under their parent', async () => {
      const home = (await getTree()).find((node) => node.key === 'HOME')!;
      await create({ key: 'REPORTS', label: 'Reports', group: 0, sortOrder: 2, parentId: home.id }).expect(201);
      await create({ key: 'DASHBOARD', label: 'Dashboard', group: 0, sortOrder: 1, parentId: home.id }).expect(201);

      const nested = (await getTree()).find((node) => node.key === 'HOME')!;
      expect(nested.children.map((node) => node.key)).toEqual(['DASHBOARD', 'REPORTS']);
    });

    it('needs an access token', async () => {
      await request(server()).get(workspaceUrl(WORKSPACE_ENDPOINTS.GET_TREE)).expect(401);
    });
  });

  describe('POST /workspace/create', () => {
    it('rejects a duplicated key', async () => {
      const response = await create({ key: 'HOME', label: 'Home again', group: 0 }).expect(409);

      expect(response.body).toMatchObject({ errorCode: 'WORKSPACE-001' });
    });

    it('rejects an unknown parent', async () => {
      const response = await create({ key: 'ORPHAN', label: 'Orphan', group: 0, parentId: 999_999 }).expect(400);

      expect(response.body).toMatchObject({ errorCode: 'WORKSPACE-002' });
    });

    it('answers 403 to a member', async () => {
      await create({ key: 'REPORTS', label: 'Reports', group: 0 }, memberToken).expect(403);
    });
  });

  describe('PUT /workspace/update/:id', () => {
    it('updates the label', async () => {
      const home = (await getTree()).find((node) => node.key === 'HOME')!;

      await request(server())
        .put(workspaceUrl(WORKSPACE_ENDPOINTS.UPDATE, home.id))
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ label: 'Start' })
        .expect(200);

      const [row] = await dataSource.query<{ label: string }[]>('SELECT "label" FROM "workspace" WHERE "id" = $1', [
        home.id,
      ]);
      expect(row.label).toBe('Start');
    });

    it('validates the body like the create route', async () => {
      const home = (await getTree()).find((node) => node.key === 'HOME')!;

      await request(server())
        .put(workspaceUrl(WORKSPACE_ENDPOINTS.UPDATE, home.id))
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ group: 'not-a-number' })
        .expect(400);
    });

    // Flow 24: the catalog form clears the parent with null to move a workspace to the root.
    it('moves a workspace to the root with parentId null', async () => {
      const home = (await getTree()).find((node) => node.key === 'HOME')!;
      const child = await create({ key: 'REPORTS', label: 'Reports', group: 0, parentId: home.id }).expect(201);

      await request(server())
        .put(workspaceUrl(WORKSPACE_ENDPOINTS.UPDATE, (child.body as { id: number }).id))
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ parentId: null })
        .expect(200);

      expect((await getTree()).map((node) => node.key)).toContain('REPORTS');
    });

    it('rejects the key of another workspace', async () => {
      const home = (await getTree()).find((node) => node.key === 'HOME')!;

      await request(server())
        .put(workspaceUrl(WORKSPACE_ENDPOINTS.UPDATE, home.id))
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ key: 'USERS_ADMINISTRATION' })
        .expect(409);
    });

    it('answers 404 for an unknown workspace', async () => {
      const response = await request(server())
        .put(workspaceUrl(WORKSPACE_ENDPOINTS.UPDATE, 999_999))
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ label: 'Nothing' })
        .expect(404);

      expect(response.body).toMatchObject({ errorCode: 'WORKSPACE-003' });
    });
  });

  describe('DELETE /workspace/remove/:id', () => {
    it('soft deletes: the workspace leaves the tree but its row stays', async () => {
      const home = (await getTree()).find((node) => node.key === 'HOME')!;

      await request(server())
        .delete(workspaceUrl(WORKSPACE_ENDPOINTS.REMOVE, home.id))
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect((await getTree()).map((node) => node.key)).not.toContain('HOME');
      const rows = await dataSource.query<unknown[]>('SELECT 1 FROM "workspace" WHERE "id" = $1', [home.id]);
      expect(rows).toHaveLength(1);
    });

    it('answers 403 to a member', async () => {
      const home = (await getTree()).find((node) => node.key === 'HOME')!;

      await request(server())
        .delete(workspaceUrl(WORKSPACE_ENDPOINTS.REMOVE, home.id))
        .set('Authorization', `Bearer ${memberToken}`)
        .expect(403);
    });

    // Flow 24 (G4): an inactive parent would leave its active children at the root of the menu.
    it('refuses to deactivate a workspace with active children', async () => {
      const home = (await getTree()).find((node) => node.key === 'HOME')!;
      const child = await create({ key: 'REPORTS', label: 'Reports', group: 0, parentId: home.id }).expect(201);

      const response = await request(server())
        .delete(workspaceUrl(WORKSPACE_ENDPOINTS.REMOVE, home.id))
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(409);
      expect(response.body).toMatchObject({ errorCode: 'WORKSPACE-004' });

      // Once the child is gone the parent can go too.
      await request(server())
        .delete(workspaceUrl(WORKSPACE_ENDPOINTS.REMOVE, (child.body as { id: number }).id))
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      await request(server())
        .delete(workspaceUrl(WORKSPACE_ENDPOINTS.REMOVE, home.id))
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
    });
  });

  // Flow 24 (G2): the catalog screen lists inactive workspaces too, so they can be reactivated.
  describe('GET /workspace/get-all', () => {
    it('lists every workspace, inactive ones included, and an update can reactivate one', async () => {
      const home = (await getTree()).find((node) => node.key === 'HOME')!;
      await request(server())
        .delete(workspaceUrl(WORKSPACE_ENDPOINTS.REMOVE, home.id))
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      const response = await request(server())
        .get(workspaceUrl(WORKSPACE_ENDPOINTS.GET_ALL))
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const all = response.body as { key: string; isActive: boolean }[];
      expect(all).toHaveLength(10);
      expect(all.find((workspace) => workspace.key === 'HOME')).toMatchObject({ isActive: false });

      await request(server())
        .put(workspaceUrl(WORKSPACE_ENDPOINTS.UPDATE, home.id))
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ isActive: true })
        .expect(200);
      expect((await getTree()).map((node) => node.key)).toContain('HOME');
    });

    it('answers 403 to a member', async () => {
      await request(server())
        .get(workspaceUrl(WORKSPACE_ENDPOINTS.GET_ALL))
        .set('Authorization', `Bearer ${memberToken}`)
        .expect(403);
    });
  });
});
