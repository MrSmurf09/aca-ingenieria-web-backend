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
const url = (route: string) => `/api/v1/incident/${route}`;

interface Item {
  id: number;
  title: string;
  status: string;
  apartmentId: number | null;
  reporterName: string;
}
interface Detail extends Item {
  comments: { authorName: string; body: string }[];
}

describe('Incidents (integration)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let resetRateLimits: () => void;
  const tokens: Record<string, string> = {};
  let apartmentId = 0;

  const server = () => app.getHttpServer() as App;
  const as = (who: string) => ({ Authorization: `Bearer ${tokens[who]}` });
  const incident = (extra: object = {}) => ({
    title: 'Bombillo dañado',
    description: 'El bombillo del pasillo no enciende.',
    priority: 'medium',
    ...extra,
  });
  const create = (who: string, extra: object = {}) =>
    request(server()).post(url('create')).set(as(who)).send(incident(extra));
  const createId = async (who = 'resident', extra: object = {}) =>
    ((await create(who, extra).expect(201)).body as { id: number }).id;
  const setStatus = (who: string, id: number, status: string) =>
    request(server())
      .post(url(`${id}/status`))
      .set(as(who))
      .send({ status });
  const comment = (who: string, id: number, body: string) =>
    request(server())
      .post(url(`${id}/comment`))
      .set(as(who))
      .send({ body });
  const detail = async (who: string, id: number) =>
    (
      await request(server())
        .get(url(String(id)))
        .set(as(who))
        .expect(200)
    ).body as Detail;
  const list = async (who: string, query = '') =>
    (
      await request(server())
        .get(url(`list${query}`))
        .set(as(who))
        .expect(200)
    ).body as { total: number; items: Item[] };
  const remove = (who: string, id: number) =>
    request(server())
      .delete(url(String(id)))
      .set(as(who));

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
    const [{ id }] = await dataSource.query<{ id: number }[]>(
      `INSERT INTO "apartment" ("tower", "number", "floor") VALUES ('A', '101', 1) RETURNING "id"`
    );
    apartmentId = id;
    const people = [
      ['admin', 'admin'],
      ['porter', 'porter'],
      ['resident', 'resident'],
      ['neighbor', 'resident'],
    ] as const;
    for (const [who, role] of people) {
      const user = await insertUser(dataSource, { email: `${who}@example.com` });
      await setUserRole(dataSource, user.id, role);
      if (who === 'resident') {
        await dataSource.query(
          `INSERT INTO "apartment_resident" ("apartmentId", "userId", "relation") VALUES ($1, $2, 'owner')`,
          [apartmentId, user.id]
        );
      }
      const response = await request(server())
        .post(`/api/v1/${AUTH_ENDPOINTS.CONTROLLER_PATH}/${AUTH_ENDPOINTS.LOGIN}`)
        .set('credential-auth', base64(TEST_PASSWORD))
        .send({ email: user.email })
        .expect(201);
      tokens[who] = (response.body as { token: string }).token;
    }
  });

  it('ties the incident to the reporter and their apartment (AC1)', async () => {
    await createId('resident', { apartmentId: 999999 });
    await createId('porter');
    await createId('admin', { apartmentId });

    const { items } = await list('admin');
    expect(items.map((item) => item.apartmentId).sort()).toEqual([null, apartmentId, apartmentId].sort());
    const [own] = (await list('resident')).items;
    expect(own).toMatchObject({ apartmentId, status: 'open' });
    expect(own?.reporterName.length).toBeGreaterThan(0);
    await create('admin', { apartmentId: 999999 }).expect(404);
  });

  it('shows each person only their own incidents (AC2)', async () => {
    const id = await createId('resident');

    expect((await list('neighbor')).total).toBe(0);
    await request(server())
      .get(url(String(id)))
      .set(as('neighbor'))
      .expect(404);
    await comment('neighbor', id, 'hola').expect(404);
    expect((await list('admin')).total).toBe(1);
  });

  it('lets the author edit only while open (AC3)', async () => {
    const id = await createId();
    const edit = (who: string) =>
      request(server())
        .put(url(`update/${id}`))
        .set(as(who))
        .send(incident({ title: 'Título nuevo', priority: 'high' }));

    await edit('neighbor').expect(404);
    await edit('resident').expect(200);
    expect(await detail('resident', id)).toMatchObject({ title: 'Título nuevo' });
    await setStatus('admin', id, 'in_progress').expect(201);
    await edit('resident').expect(409);
  });

  it('lets only MANAGE move the status, by the allowed transitions (AC4)', async () => {
    const id = await createId();

    await setStatus('resident', id, 'in_progress').expect(403);
    await setStatus('porter', id, 'in_progress').expect(403);
    await setStatus('admin', id, 'resolved').expect(409);
    await setStatus('admin', id, 'in_progress').expect(201);
    await setStatus('admin', id, 'in_progress').expect(409);
    await setStatus('admin', id, 'resolved').expect(201);
    await setStatus('admin', id, 'in_progress').expect(201);
    await setStatus('admin', id, 'resolved').expect(201);
    await setStatus('admin', id, 'closed').expect(201);
    await setStatus('admin', id, 'open').expect(409);
    await request(server())
      .post(url(`${id}/status`))
      .set(as('admin'))
      .send({ status: 'nope' })
      .expect(400);
  });

  it('keeps the conversation in order and closes it with the incident (AC5, AC6)', async () => {
    const id = await createId();

    await comment('resident', id, 'Sigue sin encender.').expect(201);
    await comment('admin', id, 'Enviamos al electricista.').expect(201);
    await comment('resident', id, '').expect(400);
    await comment('resident', id, 'x'.repeat(1001)).expect(400);

    const { comments } = await detail('resident', id);
    expect(comments.map((item) => item.body)).toEqual(['Sigue sin encender.', 'Enviamos al electricista.']);
    expect(comments.every((item) => item.authorName.length > 0)).toBe(true);

    await setStatus('admin', id, 'closed').expect(201);
    await comment('admin', id, 'Tarde.').expect(409);
  });

  it('refuses bad data (AC7)', async () => {
    await create('resident', { title: 'ab' }).expect(400);
    await create('resident', { title: 'x'.repeat(121) }).expect(400);
    await create('resident', { description: '' }).expect(400);
    await create('resident', { description: 'x'.repeat(2001) }).expect(400);
    await create('resident', { priority: 'urgent' }).expect(400);
  });

  it('lets only an administrator delete, and not while in progress (AC8)', async () => {
    const id = await createId();

    await remove('resident', id).expect(403);
    await remove('porter', id).expect(403);
    await setStatus('admin', id, 'in_progress').expect(201);
    await remove('admin', id).expect(409);
    await setStatus('admin', id, 'resolved').expect(201);
    await remove('admin', id).expect(200);
    expect((await list('admin')).total).toBe(0);
  });

  it('filters by status, priority and text', async () => {
    const id = await createId('resident', { title: 'Fuga de agua', priority: 'high' });
    await createId('resident', { title: 'Bombillo' });
    await setStatus('admin', id, 'in_progress').expect(201);

    expect((await list('admin', '?status=in_progress')).total).toBe(1);
    expect((await list('admin', '?priority=high')).items[0]?.title).toBe('Fuga de agua');
    expect((await list('admin', '?search=FUGA')).total).toBe(1);
    expect((await list('admin', '?search=%25')).total).toBe(0);
  });
});
