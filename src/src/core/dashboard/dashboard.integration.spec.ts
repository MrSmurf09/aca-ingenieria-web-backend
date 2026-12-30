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
  resetDatabase,
  seedCatalog,
  setUserRole,
} from '../../testing/create-test-app';

// clock
import { today } from '../booking/booking-clock';

// constant
import * as AUTH_ENDPOINTS from '../authentication/constants/authentication.endpoints.json';

const base64 = (value: string) => Buffer.from(value).toString('base64');
const FUTURE = '2999-01-01';

interface Summary {
  visits?: { today: number; inside: number; upcoming: { id: number; tower: string; number: string }[] };
  reservations?: { pending: number; today?: number; upcoming: { id: number; commonAreaName: string }[] };
  incidents?: { open: number; inProgress: number; recent: { title: string }[] };
  apartments?: { total: number; withoutResidents: number };
}

describe('Dashboard (integration)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let resetRateLimits: () => void;
  const tokens: Record<string, string> = {};
  const ids: Record<string, number> = {};

  const server = () => app.getHttpServer() as App;
  const summary = (who: string) =>
    request(server())
      .get('/api/v1/dashboard/summary')
      .set({ Authorization: `Bearer ${tokens[who]}` });
  const body = async (who: string) => (await summary(who).expect(200)).body as Summary;
  const run = <T>(sql: string, params: unknown[] = []) => dataSource.query<T[]>(sql, params);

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

    const apartments: number[] = [];
    for (const number of ['101', '202', '303']) {
      const [{ id }] = await run<{ id: number }>(
        `INSERT INTO "apartment" ("tower", "number", "floor") VALUES ('A', $1, 1) RETURNING "id"`,
        [number]
      );
      apartments.push(id);
    }
    const [apartA, apartB] = apartments as [number, number, number];

    const people = [
      ['admin', 'admin'],
      ['porter', 'porter'],
      ['resident', 'resident'],
      ['neighbor', 'resident'],
      ['homeless', 'resident'],
      ['plainResident', 'resident'],
      ['member', 'member'],
      ['nobody', null],
    ] as const;
    for (const [who, role] of people) {
      const user = await insertUser(dataSource, { email: `${who}@example.com` });
      ids[who] = user.id;
      if (role) await setUserRole(dataSource, user.id, role);
      // The resident role has no HOME by default (the panel was taken out of it): these three are given it one by one,
      // to keep testing what the panel shows to someone who does hold it.
      if (['resident', 'neighbor', 'homeless'].includes(who))
        await insertOverride(dataSource, user.id, 'HOME.VIEW', 'grant');
      const home = who === 'resident' ? apartA : who === 'neighbor' ? apartB : undefined;
      if (home) {
        await run(`INSERT INTO "apartment_resident" ("apartmentId", "userId", "relation") VALUES ($1, $2, 'owner')`, [
          home,
          user.id,
        ]);
      }
      const response = await request(server())
        .post(`/api/v1/${AUTH_ENDPOINTS.CONTROLLER_PATH}/${AUTH_ENDPOINTS.LOGIN}`)
        .set('credential-auth', base64(TEST_PASSWORD))
        .send({ email: user.email })
        .expect(201);
      tokens[who] = (response.body as { token: string }).token;
    }

    const day = today();
    const visit = (apartment: number, status: string, date: string, name: string, deleted = false) =>
      run(
        `INSERT INTO "visit" ("apartmentId", "createdById", "visitorName", "visitorDocument", "visitDate", "status", "deletedAt")
         VALUES ($1, $2, $3, '1', $4, $5, ${deleted ? 'now()' : 'NULL'})`,
        [apartment, ids['admin'], name, date, status]
      );
    await visit(apartA, 'expected', day, 'v1');
    await visit(apartA, 'expected', FUTURE, 'v2');
    await visit(apartB, 'expected', day, 'v3');
    await visit(apartA, 'inside', day, 'v4');
    await visit(apartB, 'cancelled', day, 'v5');
    await visit(apartA, 'expected', day, 'v6-deleted', true);

    const [{ id: area }] = await run<{ id: number }>(
      `INSERT INTO "common_area" ("name", "capacity", "openTime", "closeTime") VALUES ('Salón', 20, '06:00', '23:00') RETURNING "id"`
    );
    const reservation = (apartment: number, date: string, status: string, start: string) =>
      run(
        `INSERT INTO "reservation" ("commonAreaId", "apartmentId", "createdById", "date", "startTime", "endTime", "status")
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [area, apartment, ids['admin'], date, start, `${start.slice(0, 2)}:59`, status]
      );
    await reservation(apartA, day, 'pending', '10:00');
    await reservation(apartB, day, 'approved', '12:00');
    await reservation(apartA, FUTURE, 'approved', '09:00');
    await reservation(apartA, day, 'cancelled', '14:00');

    const incident = (reporter: string, status: string, title: string) =>
      run(`INSERT INTO "incident" ("reportedById", "title", "description", "status") VALUES ($1, $2, 'x', $3)`, [
        ids[reporter],
        title,
        status,
      ]);
    await incident('resident', 'open', 'i1');
    await incident('neighbor', 'in_progress', 'i2');
    await incident('resident', 'closed', 'i3');
    await incident('admin', 'open', 'i4');
  });

  it('gives the administration every section, with counts that match the data (AC1, AC4)', async () => {
    const result = await body('admin');

    expect(result.visits).toMatchObject({ today: 2, inside: 1 });
    expect(result.visits?.upcoming).toHaveLength(3);
    expect(result.reservations).toMatchObject({ pending: 1, today: 2 });
    expect(result.reservations?.upcoming).toHaveLength(3);
    expect(result.incidents).toMatchObject({ open: 2, inProgress: 1 });
    expect(result.incidents?.recent.map((item) => item.title)).toEqual(['i4', 'i2', 'i1']);
    expect(result.apartments).toEqual({ total: 3, withoutResidents: 1 });
  });

  it('gives the gate the whole day but only its own incidents and no apartments (AC2)', async () => {
    const result = await body('porter');

    expect(result.visits).toMatchObject({ today: 2, inside: 1 });
    expect(result.reservations).toMatchObject({ pending: 1, today: 2 });
    expect(result.incidents).toEqual({ open: 0, inProgress: 0, recent: [] });
    expect(result.apartments).toBeUndefined();
  });

  it('limits a resident to their apartment and their own reports (AC3)', async () => {
    const resident = await body('resident');
    expect(resident.visits).toMatchObject({ today: 1, inside: 1 });
    expect(resident.visits?.upcoming).toHaveLength(2);
    expect(resident.reservations?.pending).toBe(1);
    expect(resident.reservations?.today).toBeUndefined();
    expect(resident.reservations?.upcoming).toHaveLength(2);
    expect(resident.incidents).toMatchObject({ open: 1, inProgress: 0 });
    expect(resident.incidents?.recent.map((item) => item.title)).toEqual(['i1']);
    expect(resident.apartments).toBeUndefined();

    const neighbor = await body('neighbor');
    expect(neighbor.visits).toMatchObject({ today: 1, inside: 0 });
    expect(neighbor.incidents).toMatchObject({ open: 0, inProgress: 1 });
  });

  it('answers empty sections, not an error, to a resident without an apartment (AC3)', async () => {
    const result = await body('homeless');

    expect(result.visits).toEqual({ today: 0, inside: 0, upcoming: [] });
    expect(result.reservations).toEqual({ pending: 0, upcoming: [] });
    expect(result.incidents).toEqual({ open: 0, inProgress: 0, recent: [] });
  });

  it('leaves out the sections the person cannot see and refuses without HOME.VIEW (AC5)', async () => {
    expect(await body('member')).toEqual({});
    await summary('nobody').expect(403);
    // The resident role has no HOME by default, so a plain resident gets no panel.
    await summary('plainResident').expect(403);
    await request(server()).get('/api/v1/dashboard/summary').expect(401);
  });
});
