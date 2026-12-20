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
import * as ACTION_ENDPOINTS from './constants/action.endpoints.json';

const base64 = (value: string) => Buffer.from(value).toString('base64');
const authUrl = (route: string) => `/api/v1/${AUTH_ENDPOINTS.CONTROLLER_PATH}/${route}`;
const actionUrl = (route: string, id?: number) =>
  `/api/v1/${ACTION_ENDPOINTS.CONTROLLER_PATH}/${route.replace(':id', String(id))}`;

interface ActionRow {
  id: number;
  key: string;
  label: string;
  isActive: boolean;
}

describe('Action catalog (integration)', () => {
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

  const actionByKey = async (key: string): Promise<ActionRow> => {
    const [row] = await dataSource.query<ActionRow[]>('SELECT * FROM "action" WHERE "key" = $1', [key]);
    return row;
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
    adminToken = await tokenFor(admin.email);
    memberToken = await tokenFor(member.email);
  });

  it('GET /action/get-all is open to any signed-in user', async () => {
    const response = await request(server())
      .get(actionUrl(ACTION_ENDPOINTS.GET_ALL))
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(200);

    expect((response.body as ActionRow[]).map((action) => action.key).sort()).toEqual([
      'CREATE',
      'DELETE',
      'EDIT',
      'MANAGE',
      'VIEW',
    ]);
  });

  it('POST /action/create creates an action and rejects a duplicated key', async () => {
    await request(server())
      .post(actionUrl(ACTION_ENDPOINTS.CREATE))
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ key: 'EXPORT', label: 'Export' })
      .expect(201);

    const response = await request(server())
      .post(actionUrl(ACTION_ENDPOINTS.CREATE))
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ key: 'EXPORT', label: 'Export again' })
      .expect(409);
    expect(response.body).toMatchObject({ errorCode: 'ACTION-001' });
  });

  it('POST /action/create answers 403 to a member', async () => {
    await request(server())
      .post(actionUrl(ACTION_ENDPOINTS.CREATE))
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ key: 'EXPORT', label: 'Export' })
      .expect(403);
  });

  it('PUT /action/update/:id updates the label', async () => {
    const view = await actionByKey('VIEW');

    await request(server())
      .put(actionUrl(ACTION_ENDPOINTS.UPDATE, view.id))
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ label: 'See' })
      .expect(200);

    expect((await actionByKey('VIEW')).label).toBe('See');
  });

  // Regression: the body was typed `Omit<UpdateActionDto, 'id'>`, which erases to Object at runtime, so the
  // ValidationPipe skipped it and a wrong type reached the database (500).
  it('PUT /action/update/:id validates the body', async () => {
    const view = await actionByKey('VIEW');

    await request(server())
      .put(actionUrl(ACTION_ENDPOINTS.UPDATE, view.id))
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: 'not-a-boolean' })
      .expect(400);
    await request(server())
      .put(actionUrl(ACTION_ENDPOINTS.UPDATE, view.id))
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ createdAt: '2000-01-01' })
      .expect(400);
  });

  it('PUT /action/update/:id answers 404 for an unknown action', async () => {
    const response = await request(server())
      .put(actionUrl(ACTION_ENDPOINTS.UPDATE, 999_999))
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ label: 'Nothing' })
      .expect(404);

    expect(response.body).toMatchObject({ errorCode: 'ACTION-002' });
  });

  it('DELETE /action/remove/:id soft deletes the action', async () => {
    const remove = await actionByKey('DELETE');

    await request(server())
      .delete(actionUrl(ACTION_ENDPOINTS.REMOVE, remove.id))
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect((await actionByKey('DELETE')).isActive).toBe(false);
  });
});
