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
import * as AUTH_ENDPOINTS from '../authentication/constants/authentication.endpoints.json';

const base64 = (value: string) => Buffer.from(value).toString('base64');
const url = (route: string) => `/api/v1/apartment/${route}`;
const body = { tower: 'A', number: '402', floor: 4 };

describe('Apartments and residents (integration)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let resetRateLimits: () => void;
  const tokens: Record<string, string> = {};
  const ids: Record<string, number> = {};

  const server = () => app.getHttpServer() as App;
  const as = (role: string) => ({ Authorization: `Bearer ${tokens[role]}` });
  const create = (data: object = body, role = 'admin') =>
    request(server()).post(url('create')).set(as(role)).send(data);
  const createId = async () => ((await create().expect(201)).body as { id: number }).id;
  const assign = (apartmentId: number, userId: number) =>
    request(server())
      .post(url(`${apartmentId}/residents`))
      .set(as('admin'))
      .send({ userId, relation: 'owner' });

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
    for (const role of ['admin', 'porter', 'resident']) {
      const user = await insertUser(dataSource, { email: `${role}@example.com` });
      await setUserRole(dataSource, user.id, role);
      ids[role] = user.id;
      const response = await request(server())
        .post(`/api/v1/${AUTH_ENDPOINTS.CONTROLLER_PATH}/${AUTH_ENDPOINTS.LOGIN}`)
        .set('credential-auth', base64(TEST_PASSWORD))
        .send({ email: user.email })
        .expect(201);
      tokens[role] = (response.body as { token: string }).token;
    }
  });

  it('creates, lists, searches and updates an apartment', async () => {
    const id = await createId();
    await request(server())
      .put(url(`update/${id}`))
      .set(as('admin'))
      .send({ ...body, floor: 5 })
      .expect(200);

    const list = await request(server()).get(url('list?search=402')).set(as('porter')).expect(200);
    expect(list.body).toMatchObject({ total: 1, items: [{ tower: 'A', number: '402', floor: 5, residents: [] }] });
    const none = await request(server()).get(url('list?search=%25')).set(as('admin')).expect(200);
    expect(none.body).toMatchObject({ total: 0 });
  });

  it('rejects a repeated apartment and invalid data', async () => {
    await createId();
    await create().expect(409);
    await create({ tower: '', number: '1', floor: -1 }).expect(400);
  });

  it('answers 401 without a session and 403 without the permission', async () => {
    await request(server()).get(url('list')).expect(401);
    await request(server()).get(url('list')).set(as('resident')).expect(403);
    await create(body, 'porter').expect(403);
  });

  it('assigns a resident once, and only to users with that role', async () => {
    const id = await createId();
    await assign(id, ids['porter']).expect(400);
    await assign(id, ids['resident']).expect(201);
    await assign(id, ids['resident']).expect(409);

    const free = await request(server()).get(url('available-residents')).set(as('admin')).expect(200);
    expect(free.body).toEqual([]);
  });

  it('only deletes an empty apartment, and its number can be used again', async () => {
    const id = await createId();
    await assign(id, ids['resident']).expect(201);
    await request(server())
      .delete(url(String(id)))
      .set(as('admin'))
      .expect(409);
    await request(server())
      .delete(url(`${id}/residents/${ids['resident']}`))
      .set(as('admin'))
      .expect(200);
    await request(server())
      .delete(url(String(id)))
      .set(as('admin'))
      .expect(200);
    await request(server())
      .delete(url(String(id)))
      .set(as('admin'))
      .expect(404);
    await create().expect(201);
  });

  it('still lists the apartments after a resident user is deleted and frees the apartment', async () => {
    const id = await createId();
    await assign(id, ids['resident']).expect(201);
    await request(server()).delete(`/api/v1/user/${ids['resident']}`).set(as('admin')).expect(200);

    const list = await request(server()).get(url('list')).set(as('admin')).expect(200);

    const { items } = list.body as { items: { id: number; residents: unknown[] }[] };
    expect(items.find((apartment) => apartment.id === id)?.residents).toEqual([]);
  });
});
