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
import * as USER_ENDPOINTS from './constants/user.endpoints.json';

interface UsersPage {
  items: Record<string, unknown>[];
  total: number;
  page: number;
  limit: number;
}

const base64 = (value: string) => Buffer.from(value).toString('base64');
const listUrl = `/api/v1/${USER_ENDPOINTS.CONTROLLER_PATH}/${USER_ENDPOINTS.LIST_USERS}`;

// Rows for listing only (nobody logs in with them), so a fixed hash avoids argon2's cost per row.
async function insertListedUsers(dataSource: DataSource, names: string[]): Promise<void> {
  for (const [index, name] of names.entries()) {
    await dataSource.query(
      'INSERT INTO "users" ("name", "nickName", "email", "password", "isState") VALUES ($1, $2, $3, $4, true)',
      [name, `nick-${index}`, `user-${String(index).padStart(2, '0')}@example.com`, 'not-a-real-hash']
    );
  }
}

describe('GET /user/list-users — paging, search and filters (integration)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let resetRateLimits: () => void;
  let adminToken: string;
  let memberToken: string;

  const server = () => app.getHttpServer() as App;

  const tokenFor = async (email: string): Promise<string> => {
    const response = await request(server())
      .post(`/api/v1/${AUTH_ENDPOINTS.CONTROLLER_PATH}/${AUTH_ENDPOINTS.LOGIN}`)
      .set('credential-auth', base64(TEST_PASSWORD))
      .send({ email });
    expect(response.status).toBe(201);
    return (response.body as { token: string }).token;
  };

  const list = (query: Record<string, string | string[]>, token = adminToken) =>
    request(server()).get(listUrl).query(query).set('Authorization', `Bearer ${token}`);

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

  it('pages the users and reports the total (AC1)', async () => {
    // 23 listed + the admin and the member = 25.
    await insertListedUsers(
      dataSource,
      Array.from({ length: 23 }, (_, index) => `User ${String(index).padStart(2, '0')}`)
    );

    const second = (await list({ page: '2', limit: '10' }).expect(200)).body as UsersPage;
    expect(second).toMatchObject({ total: 25, page: 2, limit: 10 });
    expect(second.items).toHaveLength(10);

    const third = (await list({ page: '3', limit: '10' }).expect(200)).body as UsersPage;
    expect(third.items).toHaveLength(5);

    const beyond = (await list({ page: '9', limit: '10' }).expect(200)).body as UsersPage;
    expect(beyond).toMatchObject({ items: [], total: 25 });
  });

  it('uses page 1 and 20 items by default', async () => {
    const body = (await list({}).expect(200)).body as UsersPage;
    expect(body).toMatchObject({ page: 1, limit: 20, total: 2 });
  });

  it('searches name, nickname and email without case, and treats % and _ literally (AC2)', async () => {
    await insertListedUsers(dataSource, ['Grace Hopper', 'Alan Turing', '100% Margaret', 'Under_score']);

    const byName = (await list({ search: 'HOPPER' }).expect(200)).body as UsersPage;
    expect(byName.items.map((user) => user.name)).toEqual(['Grace Hopper']);

    const byEmail = (await list({ search: 'member@' }).expect(200)).body as UsersPage;
    expect(byEmail.items.map((user) => user.email)).toEqual(['member@example.com']);

    const byNickName = (await list({ search: 'nick-1' }).expect(200)).body as UsersPage;
    expect(byNickName.items.map((user) => user.name)).toEqual(['Alan Turing']);

    const percent = (await list({ search: '%' }).expect(200)).body as UsersPage;
    expect(percent.items.map((user) => user.name)).toEqual(['100% Margaret']);

    const underscore = (await list({ search: '_' }).expect(200)).body as UsersPage;
    expect(underscore.items.map((user) => user.name)).toEqual(['Under_score']);

    const blank = (await list({ search: '   ' }).expect(200)).body as UsersPage;
    expect(blank.total).toBe(6);
  });

  it('filters by one or several role keys and counts only the matches (AC3)', async () => {
    await insertListedUsers(dataSource, ['No Role']);

    const admins = (await list({ roleKeys: 'admin' }).expect(200)).body as UsersPage;
    expect(admins).toMatchObject({ total: 1 });
    expect(admins.items.map((user) => user.roleKey)).toEqual(['admin']);

    const both = (await list({ roleKeys: ['admin', 'member'] }).expect(200)).body as UsersPage;
    expect(both.total).toBe(2);

    const unknown = (await list({ roleKeys: 'nobody' }).expect(200)).body as UsersPage;
    expect(unknown).toMatchObject({ items: [], total: 0 });
  });

  it('sorts by an allowed column and keeps ties stable across pages (AC4)', async () => {
    await insertListedUsers(dataSource, ['Same', 'Same', 'Same', 'Same']);

    const byEmail = (await list({ sortBy: 'email', order: 'DESC' }).expect(200)).body as UsersPage;
    const emails = byEmail.items.map((user) => user.email as string);
    expect(emails).toEqual([...emails].sort().reverse());

    const firstPage = (await list({ search: 'Same', limit: '2', page: '1' }).expect(200)).body as UsersPage;
    const secondPage = (await list({ search: 'Same', limit: '2', page: '2' }).expect(200)).body as UsersPage;
    const ids = [...firstPage.items, ...secondPage.items].map((user) => user.id as number);
    expect(new Set(ids).size).toBe(4);
    expect(ids).toEqual([...ids].sort((a, b) => a - b));
  });

  it.each([
    [{ page: '0' }],
    [{ limit: '101' }],
    [{ limit: '0' }],
    [{ page: 'abc' }],
    [{ sortBy: 'password' }],
    [{ order: 'sideways' }],
    [{ foo: '1' }],
  ])('rejects the invalid query %j with 400 (AC5)', async (query) => {
    await list(query).expect(400);
  });

  it('never returns password or lockout fields (AC6)', async () => {
    const body = (await list({}).expect(200)).body as UsersPage;
    for (const user of body.items) {
      expect(Object.keys(user).sort()).toEqual([
        'avatarFileId',
        'email',
        'id',
        'isState',
        'name',
        'nickName',
        'pendingActivation',
        'roleKey',
      ]);
    }
  });

  it('answers 403 to a member (AC7)', async () => {
    await list({}, memberToken).expect(403);
  });
});
