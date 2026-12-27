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
const url = (route: string) => `/api/v1/log/${route}`;
// The name insertUser gives every account.
const ACCOUNT_NAME = 'Ada Lovelace';

interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}
interface ActivityItem {
  id: number;
  module: string | null;
  action: string;
  userName: string | null;
  url: string | null;
}

describe('Log viewer (integration)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let resetRateLimits: () => void;
  const tokens: Record<string, string> = {};
  const ids: Record<string, number> = {};

  const server = () => app.getHttpServer() as App;
  const as = (role: string) => ({ Authorization: `Bearer ${tokens[role]}` });
  const get = (route: string, role = 'admin') => request(server()).get(url(route)).set(as(role));
  const list = async (query = ''): Promise<Page<ActivityItem>> =>
    (await get(`list${query}`).expect(200)).body as Page<ActivityItem>;

  const insertLog = async (values: Record<string, unknown> = {}): Promise<number> => {
    const row = {
      action: 'Some action',
      method: 'POST',
      url: '/api/v1/some',
      status: 'success',
      statusCode: 201,
      module: 'apartments',
      createdAt: '2026-12-20 15:00:00',
      ...values,
    };
    const columns = Object.keys(row);
    const result = await dataSource.query<{ id: number }[]>(
      `INSERT INTO "log" (${columns.map((column) => `"${column}"`).join(', ')}) VALUES (${columns.map((_, index) => `$${index + 1}`).join(', ')}) RETURNING "id"`,
      Object.values(row)
    );
    return result[0].id;
  };

  const insertError = async (values: Record<string, unknown> = {}): Promise<number> => {
    const row = {
      level: 'error',
      message: 'Something failed',
      createdAt: '2026-12-20 15:00:00',
      ...values,
    };
    const columns = Object.keys(row);
    const result = await dataSource.query<{ id: number }[]>(
      `INSERT INTO "log_error" (${columns.map((column) => `"${column}"`).join(', ')}) VALUES (${columns.map((_, index) => `$${index + 1}`).join(', ')}) RETURNING "id"`,
      Object.values(row)
    );
    return result[0].id;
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
    // The three logins above wrote their own audit rows, a moment later: start from an empty trail.
    await vi.waitFor(async () => {
      const [{ total }] = await dataSource.query<{ total: string }[]>('SELECT COUNT(*) AS "total" FROM "log"');
      expect(Number(total)).toBeGreaterThanOrEqual(3);
    });
    await dataSource.query('TRUNCATE TABLE "log", "log_error" RESTART IDENTITY');
  });

  describe('who can read it (AC2)', () => {
    const routes = ['list', 'modules', 'errors', '1', 'errors/1'];

    it.each(routes)('needs a token on GET /log/%s', async (route) => {
      await request(server()).get(url(route)).expect(401);
    });

    it.each(['porter', 'resident'])('refuses %s on every route', async (role) => {
      for (const route of routes) await get(route, role).expect(403);
    });
  });

  describe('GET /log/list', () => {
    it('lists newest first with the name of the account that acted', async () => {
      await insertLog({ action: 'Old', createdAt: '2026-12-01 10:00:00' });
      await insertLog({ action: 'New', createdAt: '2026-12-02 10:00:00', userId: ids['admin'] });

      const page = await list();

      expect(page.total).toBe(2);
      expect(page.items.map((item) => item.action)).toEqual(['New', 'Old']);
      expect(page.items[0]?.userName).toBe(ACCOUNT_NAME);
      expect(page.items[1]?.userName).toBeNull();
    });

    it('orders oldest first when asked and paginates', async () => {
      for (let day = 1; day <= 5; day += 1)
        await insertLog({ action: `Action ${day}`, createdAt: `2026-12-0${day} 10:00:00` });

      const second = await list('?order=ASC&limit=2&page=2');

      expect(second.total).toBe(5);
      expect(second.page).toBe(2);
      expect(second.items.map((item) => item.action)).toEqual(['Action 3', 'Action 4']);
    });

    it('filters by module, result, method, action, account and text, alone and together (AC4)', async () => {
      await insertLog({
        module: 'authentication',
        action: 'User login',
        method: 'POST',
        status: 'failure',
        statusCode: 401,
        userId: ids['porter'],
        url: '/api/v1/authentication/login',
      });
      await insertLog({ module: 'authentication', action: 'Logout', method: 'POST', userId: ids['admin'] });
      await insertLog({
        module: 'visits',
        action: 'Check in a visit',
        method: 'POST',
        userId: ids['admin'],
        requestId: 'req-visit-1',
      });
      await insertLog({
        module: 'visits',
        action: 'Delete a visit',
        method: 'DELETE',
        userId: ids['admin'],
        actor: 'ma***@example.com',
      });
      const actions = async (query: string) => (await list(query)).items.map((item) => item.action).sort();

      expect(await actions('?module=authentication')).toEqual(['Logout', 'User login']);
      expect(await actions('?result=failure')).toEqual(['User login']);
      expect(await actions('?method=DELETE')).toEqual(['Delete a visit']);
      expect(await actions('?action=visit')).toEqual(['Check in a visit', 'Delete a visit']);
      expect(await actions(`?userId=${ids['porter']}`)).toEqual(['User login']);
      expect(await actions('?search=req-visit')).toEqual(['Check in a visit']);
      expect(await actions('?search=ma***')).toEqual(['Delete a visit']);
      expect(await actions('?module=visits&method=POST')).toEqual(['Check in a visit']);
      expect(await actions('?module=visits&result=failure')).toEqual([]);
    });

    it('treats % and _ in the search as plain characters', async () => {
      await insertLog({ action: 'Plain', url: '/api/v1/a' });
      await insertLog({ action: 'Percent', url: '/api/v1/100%done' });

      expect((await list('?search=%25')).items.map((item) => item.action)).toEqual(['Percent']);
      expect((await list('?search=_')).items).toEqual([]);
    });

    it('takes whole days in Bogota time (the day starts at 05:00 UTC)', async () => {
      await insertLog({ action: 'Before', createdAt: '2026-12-26 04:59:59' });
      await insertLog({ action: 'First of the day', createdAt: '2026-12-26 05:00:00' });
      await insertLog({ action: 'Last of the day', createdAt: '2026-12-27 04:59:59' });
      await insertLog({ action: 'After', createdAt: '2026-12-27 05:00:00' });

      const oneDay = (await list('?from=2026-12-26&to=2026-12-26&order=ASC')).items.map((item) => item.action);
      const fromOnly = (await list('?from=2026-12-27')).items.map((item) => item.action);
      const toOnly = (await list('?to=2026-12-25&order=ASC')).items.map((item) => item.action);

      expect(oneDay).toEqual(['First of the day', 'Last of the day']);
      expect(fromOnly).toEqual(['After']);
      expect(toOnly).toEqual(['Before']);
    });

    it.each([
      '?result=maybe',
      '?method=TRACE',
      '?from=26-12-2026',
      '?from=2026-02-31',
      '?to=tomorrow',
      '?limit=0',
      '?page=0',
      '?userId=abc',
      `?search=${'x'.repeat(101)}`,
      '?order=sideways',
    ])('answers 400 for the filter %s', async (query) => {
      await get(`list${query}`).expect(400);
    });

    it('never shows a secret in the trail of a real login (AC3)', async () => {
      await request(server())
        .post(`/api/v1/${AUTH_ENDPOINTS.CONTROLLER_PATH}/${AUTH_ENDPOINTS.LOGIN}`)
        .set('credential-auth', base64(TEST_PASSWORD))
        .send({ email: 'admin@example.com' })
        .expect(201);
      await vi.waitFor(async () => expect((await list('?module=authentication')).total).toBeGreaterThan(0));

      const trail = await get('list?module=authentication').expect(200);
      const entry = (trail.body as Page<ActivityItem>).items[0];
      const detail = await get(String(entry.id)).expect(200);

      for (const text of [JSON.stringify(trail.body), JSON.stringify(detail.body)]) {
        expect(text).not.toContain(TEST_PASSWORD);
        expect(text).not.toContain(base64(TEST_PASSWORD));
        expect(text).not.toContain(tokens['admin']);
        expect(text).not.toMatch(/refresh.?token/i);
      }
    });
  });

  describe('GET /log/modules', () => {
    it('answers the distinct modules in order', async () => {
      await insertLog({ module: 'visits' });
      await insertLog({ module: 'authentication' });
      await insertLog({ module: 'visits' });
      await insertLog({ module: null });

      const response = await get('modules').expect(200);

      expect(response.body).toEqual(['authentication', 'visits']);
    });
  });

  describe('GET /log/:id', () => {
    it('answers the entry with redacted data even when the row was stored with secrets', async () => {
      const id = await insertLog({
        module: 'authentication',
        requestId: 'req-1',
        body: JSON.stringify({ email: 'a@b.com', password: 'plain', nested: { refreshToken: 'abc', code: '123456' } }), // pragma: allowlist secret
        query: JSON.stringify({ token: 'abc', page: '2' }),
        params: JSON.stringify({ id: '7' }),
        url: '/api/v1/x?token=abc&page=2',
        description: 'Why it happened',
      });

      const response = await get(String(id)).expect(200);

      expect(response.body).toMatchObject({
        id,
        description: 'Why it happened',
        body: { email: 'a@b.com', password: '[REDACTED]', nested: { refreshToken: '[REDACTED]', code: '[REDACTED]' } },
        query: { token: '[REDACTED]', page: '2' },
        params: { id: '7' },
        url: '/api/v1/x?token=[REDACTED]&page=2',
      });
    });

    it('answers a column that is not JSON as unreadable, never as it is', async () => {
      const id = await insertLog({ body: 'password=hunter2' }); // pragma: allowlist secret

      const response = await get(String(id)).expect(200);

      expect((response.body as { body: string }).body).toBe('[UNREADABLE]');
    });

    it('links the server errors of the same request', async () => {
      const id = await insertLog({ requestId: 'req-9' });
      await insertError({ requestId: 'req-9', message: 'Same request', errorCode: 'X-1' });
      await insertError({ requestId: 'req-other', message: 'Another request' });

      const response = await get(String(id)).expect(200);

      expect(
        (response.body as { relatedErrors: { message: string }[] }).relatedErrors.map((error) => error.message)
      ).toEqual(['Same request']);
    });

    it('answers 404 for an entry that does not exist and 400 for an id that is not a number', async () => {
      await get('999').expect(404);
      await get('abc').expect(400);
    });
  });

  describe('server errors', () => {
    it('lists, filters and paginates', async () => {
      await insertError({
        level: 'error',
        errorCode: 'USER-004',
        context: 'GET /api/v1/user/:id',
        message: 'User gone',
        url: '/api/v1/user/9',
        createdAt: '2026-12-02 10:00:00',
      });
      await insertError({
        level: 'warn',
        errorCode: 'APARTMENT-002',
        context: 'GET /api/v1/apartment/:id',
        message: 'Apartment gone',
        requestId: 'req-a',
        createdAt: '2026-12-01 10:00:00',
      });
      const messages = async (query: string) =>
        ((await get(`errors${query}`).expect(200)).body as Page<{ message: string }>).items.map(
          (error) => error.message
        );

      expect(await messages('')).toEqual(['User gone', 'Apartment gone']);
      expect(await messages('?level=warn')).toEqual(['Apartment gone']);
      expect(await messages('?errorCode=USER-004')).toEqual(['User gone']);
      expect(await messages('?context=apartment')).toEqual(['Apartment gone']);
      expect(await messages('?search=req-a')).toEqual(['Apartment gone']);
      expect(await messages('?from=2026-12-02&to=2026-12-02')).toEqual(['User gone']);
      expect(await messages('?limit=1&page=2')).toEqual(['Apartment gone']);
      await get('errors?level=fatal').expect(400);
    });

    it('masks a secret that a stored message or stack quotes (the free text of an error)', async () => {
      const id = await insertError({
        message: 'Unexpected token in {"password":"hunter2","email":"a@b.co"}', // pragma: allowlist secret
        stack: 'Error: refreshToken=abc123 Bearer abc.def\n    at somewhere',
      });

      const list = await get('errors').expect(200);
      const detail = await get(`errors/${id}`).expect(200);

      for (const text of [JSON.stringify(list.body), JSON.stringify(detail.body)]) {
        expect(text).not.toContain('hunter2');
        expect(text).not.toContain('abc123');
        expect(text).toContain('[REDACTED]');
      }
      expect((detail.body as { stack: string }).stack).toContain('at somewhere');
    });

    it('stores a fixed text, and no stack, for a body the server could not read (never what it quotes)', async () => {
      await request(server())
        .post(`/api/v1/${AUTH_ENDPOINTS.CONTROLLER_PATH}/${AUTH_ENDPOINTS.LOGIN}`)
        .set('Content-Type', 'application/json')
        .send('{"email":"a@b.co","password":"hunter2" oops}') // pragma: allowlist secret
        .expect(400);

      await vi.waitFor(async () => {
        const [{ total }] = await dataSource.query<{ total: string }[]>('SELECT COUNT(*) AS "total" FROM "log_error"');
        expect(Number(total)).toBeGreaterThan(0);
      });
      const [stored] = await dataSource.query<{ message: string; stack: string | null }[]>(
        'SELECT "message", "stack" FROM "log_error" ORDER BY "id" DESC LIMIT 1'
      );

      expect(stored?.message).toBe('The request body could not be read.');
      expect(stored?.stack).toBeNull();
      // No column of the row, whichever one repeats the request, may hold what was submitted.
      const [row] = await dataSource.query<{ row: string }[]>(
        'SELECT row_to_json(e)::text AS "row" FROM "log_error" e ORDER BY "id" DESC LIMIT 1'
      );
      expect(row?.row).not.toContain('hunter2');
    });

    it('answers the stack, the redacted request and the activity of the same request', async () => {
      const id = await insertError({
        requestId: 'req-5',
        stack: 'Error: boom\n    at somewhere',
        request: JSON.stringify({ body: { password: 'plain', name: 'Ana' } }), // pragma: allowlist secret
        additionalInfo: JSON.stringify({ message: 'x' }),
      });
      await insertLog({ requestId: 'req-5', action: 'Same request', userId: ids['admin'] });

      const response = await get(`errors/${id}`).expect(200);

      expect(response.body).toMatchObject({
        id,
        stack: 'Error: boom\n    at somewhere',
        request: { body: { password: '[REDACTED]', name: 'Ana' } },
        additionalInfo: { message: 'x' },
        relatedActivity: [expect.objectContaining({ action: 'Same request', userName: ACCOUNT_NAME })],
      });
      await get('errors/999').expect(404);
    });
  });
});
