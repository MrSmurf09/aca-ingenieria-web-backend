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
const DAY = '2999-01-10';
const area = {
  name: 'Salón comunal',
  capacity: 40,
  openTime: '08:00',
  closeTime: '22:00',
  requiresApproval: true,
  isActive: true,
};

describe('Common areas and reservations (integration)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let resetRateLimits: () => void;
  const tokens: Record<string, string> = {};

  const server = () => app.getHttpServer() as App;
  const as = (who: string) => ({ Authorization: `Bearer ${tokens[who]}` });
  const post = (who: string, path: string, body: object = {}) =>
    request(server()).post(`/api/v1/${path}`).set(as(who)).send(body);
  const createArea = async (extra: object = {}) =>
    ((await post('admin', 'common-area/create', { ...area, ...extra }).expect(201)).body as { id: number }).id;
  const book = (who: string, commonAreaId: number, startTime = '10:00', endTime = '12:00', date = DAY) =>
    post(who, 'reservation/create', { commonAreaId, date, startTime, endTime });
  const list = async (who: string) =>
    (await request(server()).get('/api/v1/reservation/list').set(as(who)).expect(200)).body as {
      total: number;
      items: { id: number; status: string; commonAreaName: string; startTime: string }[];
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
    const people = [
      ['admin', 'admin', null],
      ['porter', 'porter', null],
      ['resident', 'resident', '101'],
      ['neighbor', 'resident', '202'],
    ] as const;
    for (const [who, role, number] of people) {
      const user = await insertUser(dataSource, { email: `${who}@example.com` });
      await setUserRole(dataSource, user.id, role);
      if (number) {
        const [{ id }] = await dataSource.query<{ id: number }[]>(
          `INSERT INTO "apartment" ("tower", "number", "floor") VALUES ('A', $1, 1) RETURNING "id"`,
          [number]
        );
        await dataSource.query(
          `INSERT INTO "apartment_resident" ("apartmentId", "userId", "relation") VALUES ($1, $2, 'owner')`,
          [id, user.id]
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

  it('manages areas with unique names and coherent hours (AC1)', async () => {
    const id = await createArea();
    await post('admin', 'common-area/create', { ...area, name: 'SALÓN COMUNAL' }).expect(409);
    await post('admin', 'common-area/create', { ...area, name: 'BBQ', closeTime: '07:00' }).expect(400);
    await post('resident', 'common-area/create', { ...area, name: 'BBQ' }).expect(403);
    await request(server())
      .put(`/api/v1/common-area/update/${id}`)
      .set(as('admin'))
      .send({ ...area, capacity: 50 })
      .expect(200);
    const response = await request(server()).get('/api/v1/common-area/list').set(as('resident')).expect(200);
    expect(response.body).toMatchObject([{ name: 'Salón comunal', capacity: 50, openTime: '08:00' }]);
  });

  it('rejects bookings outside the hours, in the past or on a closed area (AC2)', async () => {
    const id = await createArea();
    await book('resident', id, '07:00', '09:00').expect(400);
    await book('resident', id, '12:00', '11:00').expect(400);
    await book('resident', id, '10:00', '11:00', '2000-01-01').expect(400);
    await book('resident', await createArea({ name: 'Cancha', isActive: false })).expect(409);
  });

  it('never books the same time twice, even at once; back to back is fine (AC3)', async () => {
    const id = await createArea();
    const both = await Promise.all([book('resident', id), book('neighbor', id, '11:00', '13:00')]);
    expect(both.map((response) => response.status).sort()).toEqual([201, 409]);
    await book('neighbor', id, '13:00', '14:00').expect(201);
    await book('neighbor', id, '09:00', '10:00').expect(201);
  });

  it('asks for approval only where the area does (AC4, AC5)', async () => {
    await book('resident', await createArea()).expect(201);
    await book('resident', await createArea({ name: 'Cancha', requiresApproval: false })).expect(201);
    const mine = await list('resident');
    expect(mine.items.map((item) => item.status).sort()).toEqual(['approved', 'pending']);
    const pending = mine.items.find((item) => item.status === 'pending')!;

    expect((await list('neighbor')).total).toBe(0);
    expect((await list('porter')).total).toBe(2);
    await post('neighbor', `reservation/${pending.id}/cancel`).expect(404);
    await post('resident', `reservation/${pending.id}/approve`).expect(403);
    await post('porter', `reservation/${pending.id}/approve`).expect(403);
    await post('admin', `reservation/${pending.id}/approve`).expect(201);
    await post('admin', `reservation/${pending.id}/reject`).expect(409);
    await post('resident', `reservation/${pending.id}/cancel`).expect(201);
  });

  it('keeps an area with upcoming bookings, and frees the slot when cancelled (AC6)', async () => {
    const id = await createArea();
    const created = (await book('resident', id).expect(201)).body as { id: number };
    const remove = () => request(server()).delete(`/api/v1/common-area/${id}`).set(as('admin'));
    await remove().expect(409);
    await post('resident', `reservation/${created.id}/cancel`).expect(201);
    await book('neighbor', id).expect(201);
    await request(server())
      .delete(`/api/v1/reservation/${(await list('neighbor')).items[0].id}`)
      .set(as('admin'))
      .expect(200);
    await remove().expect(200);
  });
});
