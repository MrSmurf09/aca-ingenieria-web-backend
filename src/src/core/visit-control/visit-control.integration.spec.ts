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

// services
import { todayInBogota } from './visit-control.service';

// constant
import * as AUTH_ENDPOINTS from '../authentication/constants/authentication.endpoints.json';

const base64 = (value: string) => Buffer.from(value).toString('base64');
const url = (route: string) => `/api/v1/visit/${route}`;

describe('Visits (integration)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let resetRateLimits: () => void;
  const tokens: Record<string, string> = {};
  const apartments: number[] = [];

  const server = () => app.getHttpServer() as App;
  const as = (who: string) => ({ Authorization: `Bearer ${tokens[who]}` });
  const visit = (extra: object = {}) => ({
    visitorName: 'Carlos Ruiz',
    visitorDocument: '1000000000',
    visitDate: todayInBogota(),
    ...extra,
  });
  const create = (who: string, extra: object = {}) =>
    request(server()).post(url('create')).set(as(who)).send(visit(extra));
  const createId = async (who = 'resident', extra: object = {}) =>
    ((await create(who, extra).expect(201)).body as { id: number }).id;
  const act = (who: string, id: number, action: string) =>
    request(server())
      .post(url(`${id}/${action}`))
      .set(as(who));
  const list = async (who: string, query = '') =>
    (
      await request(server())
        .get(url(`list${query}`))
        .set(as(who))
        .expect(200)
    ).body as {
      total: number;
      items: { apartmentId: number; status: string; vehiclePlate: string | null }[];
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
    apartments.length = 0;
    for (const number of ['101', '202']) {
      const [{ id }] = await dataSource.query<{ id: number }[]>(
        `INSERT INTO "apartment" ("tower", "number", "floor") VALUES ('A', $1, 1) RETURNING "id"`,
        [number]
      );
      apartments.push(id);
    }
    const people = [
      ['admin', 'admin'],
      ['porter', 'porter'],
      ['resident', 'resident'],
      ['neighbor', 'resident'],
      ['homeless', 'resident'],
    ] as const;
    for (const [who, role] of people) {
      const user = await insertUser(dataSource, { email: `${who}@example.com` });
      await setUserRole(dataSource, user.id, role);
      const apartmentId = who === 'resident' ? apartments[0] : who === 'neighbor' ? apartments[1] : undefined;
      if (apartmentId) {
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

  it('ties the visit of a resident to their own apartment (AC1)', async () => {
    await createId('resident', { apartmentId: apartments[1], vehiclePlate: 'abc123' });

    const { items } = await list('resident');
    expect(items[0]).toMatchObject({ apartmentId: apartments[0], status: 'expected', vehiclePlate: 'ABC123' });
    await create('homeless').expect(409);
    expect((await list('homeless')).total).toBe(0);
  });

  it('hides the visits of other apartments (AC2)', async () => {
    const id = await createId('resident');

    expect((await list('neighbor')).total).toBe(0);
    await act('neighbor', id, 'cancel').expect(404);
    await request(server())
      .delete(url(String(id)))
      .set(as('neighbor'))
      .expect(404);
  });

  it('lets the gate see every visit and requires the apartment from it (AC3)', async () => {
    await createId('resident');
    await create('porter').expect(400);
    await createId('porter', { apartmentId: apartments[1] });

    expect((await list('porter')).total).toBe(2);
    expect((await list('porter', '?search=Ruiz&status=expected')).total).toBe(2);
  });

  it('walks a visit from entry to exit, once each (AC4, AC5)', async () => {
    const id = await createId();
    await act('resident', id, 'check-in').expect(403);
    await act('porter', id, 'check-out').expect(409);
    await act('porter', id, 'check-in').expect(201);
    await act('porter', id, 'check-in').expect(409);
    await act('resident', id, 'cancel').expect(409);
    await request(server())
      .delete(url(String(id)))
      .set(as('resident'))
      .expect(409);
    await act('porter', id, 'check-out').expect(201);
    expect((await list('porter')).items[0]?.status).toBe('left');
    // Only an administrator can erase the gate's record of a finished visit; the resident (409) and the gate (403) cannot.
    await request(server())
      .delete(url(String(id)))
      .set(as('resident'))
      .expect(409);
    await request(server())
      .delete(url(String(id)))
      .set(as('porter'))
      .expect(403);
    await request(server())
      .delete(url(String(id)))
      .set(as('admin'))
      .expect(200);
  });

  it('refuses an entry on another day, past dates and bad data (AC4, AC6)', async () => {
    const id = await createId('resident', { visitDate: '2999-01-01' });
    await act('porter', id, 'check-in').expect(409);
    await create('resident', { visitDate: '2000-01-01' }).expect(400);
    await create('resident', { visitDate: 'tomorrow' }).expect(400);
    await create('resident', { visitorName: '' }).expect(400);
  });
});
