// libraries
import { randomUUID } from 'crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';

// testing
import {
  TEST_PASSWORD,
  TestEmail,
  createTestApp,
  insertUser,
  resetDatabase,
  roleIdOf,
  seedCatalog,
  setUserRole,
} from '../../testing/create-test-app';

// cleanup
import { CleanupTasks } from '../../core/cleanup/cleanup.tasks';

// constant
import * as AUTH_ENDPOINTS from '../../core/authentication/constants/authentication.endpoints.json';
import * as USER_ENDPOINTS from '../../repositories/user/constants/user.endpoints.json';
import * as USER_ADMINISTRATION_ENDPOINTS from '../../core/user-administration/constants/user-administration.endpoints.json';

const base64 = (value: string) => Buffer.from(value).toString('base64');
const createUserUrl = `/api/v1/${USER_ADMINISTRATION_ENDPOINTS.CONTROLLER_PATH}/${USER_ADMINISTRATION_ENDPOINTS.CREATE_USER}`;
let newUser = { name: 'Grace Hopper', nickName: 'grace', email: 'grace@example.com', roleId: 0 };

describe('Idempotency-Key (integration)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let sentEmails: TestEmail[];
  let resetRateLimits: () => void;
  let adminId: number;
  let adminToken: string;

  const server = () => app.getHttpServer() as App;

  const login = async (email: string): Promise<string> => {
    const response = await request(server())
      .post(`/api/v1/${AUTH_ENDPOINTS.CONTROLLER_PATH}/${AUTH_ENDPOINTS.LOGIN}`)
      .set('credential-auth', base64(TEST_PASSWORD))
      .send({ email })
      .expect(201);
    return (response.body as { token: string }).token;
  };

  const createUser = (body: Record<string, unknown>, key?: string, token = adminToken) => {
    const call = request(server()).post(createUserUrl).set('Authorization', `Bearer ${token}`);
    return (key ? call.set('Idempotency-Key', key) : call).send(body);
  };

  // A JS date, not the database's now(): the column has no time zone, so both sides must read it the same way.
  const expireKeys = () =>
    dataSource.query(`UPDATE "idempotency_key" SET "expiresAt" = $1`, [new Date(Date.now() - 60 * 60 * 1000)]);

  const countUsers = async (email: string): Promise<number> =>
    Number(
      (await dataSource.query<{ count: string }[]>('SELECT count(*) FROM "users" WHERE email = $1', [email]))[0].count
    );

  beforeAll(async () => {
    ({ app, dataSource, sentEmails, resetRateLimits } = await createTestApp());
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
    await seedCatalog(dataSource);
    resetRateLimits();
    sentEmails.length = 0;
    newUser = { ...newUser, roleId: await roleIdOf(dataSource, 'member') };
    const admin = await insertUser(dataSource, { email: 'admin@example.com' });
    await setUserRole(dataSource, admin.id, 'admin');
    adminId = admin.id;
    adminToken = await login(admin.email);
  });

  it('runs the handler once and replays the same answer for the same key and body (AC14)', async () => {
    const key = randomUUID();

    const first = await createUser(newUser, key).expect(201);
    const second = await createUser(newUser, key).expect(201);

    const created = first.body as { id: number; temporaryPassword: string | null };
    expect(created.temporaryPassword).toEqual(expect.any(String));
    // The replay is the first answer with the one-time secret removed: the store never kept it.
    expect(second.body).toEqual({ id: created.id, temporaryPassword: null });
    expect(await countUsers(newUser.email)).toBe(1);
    await vi.waitFor(() => expect(sentEmails).toHaveLength(1));
  });

  it('answers 422 IDEMPOTENCY-001 for the same key with a different body (AC15)', async () => {
    const key = randomUUID();
    await createUser(newUser, key).expect(201);

    const response = await createUser({ ...newUser, email: 'other@example.com' }, key).expect(422);

    expect(response.body).toMatchObject({ errorCode: 'IDEMPOTENCY-001' });
    expect(await countUsers('other@example.com')).toBe(0);
  });

  it('answers 409 IDEMPOTENCY-002 while the first call with that key is still running (AC16)', async () => {
    const key = randomUUID();
    const { createHash } = await import('crypto');
    const requestHash = createHash('sha256').update(JSON.stringify(newUser)).digest('hex');
    await dataSource.query(
      `INSERT INTO "idempotency_key" ("key", "userId", "method", "path", "requestHash", "status", "expiresAt")
       VALUES ($1, $2, 'POST', $3, $4, 'in_progress', now() + interval '1 day')`,
      [key, adminId, createUserUrl, requestHash]
    );

    const response = await createUser(newUser, key).expect(409);

    expect(response.body).toMatchObject({ errorCode: 'IDEMPOTENCY-002' });
    expect(await countUsers(newUser.email)).toBe(0);
  });

  it('scopes keys per account: another user with the same key runs its own request (AC17)', async () => {
    const key = randomUUID();
    await createUser(newUser, key).expect(201);
    const other = await insertUser(dataSource, { email: 'other-admin@example.com' });
    await setUserRole(dataSource, other.id, 'admin');
    const otherToken = await login(other.email);

    await createUser({ ...newUser, nickName: 'grace2', email: 'grace2@example.com' }, key, otherToken).expect(201);

    expect(await countUsers('grace2@example.com')).toBe(1);
  });

  it('runs again when the stored key already expired, and the nightly cleanup deletes it (AC17)', async () => {
    const key = randomUUID();
    await createUser(newUser, key).expect(201);
    await expireKeys();

    // Expired: the key is free again, so the repeated request runs (and meets the duplicate email).
    await createUser(newUser, key).expect(409);

    await expireKeys();
    await app.get(CleanupTasks).run();
    const rows = await dataSource.query<unknown[]>('SELECT 1 FROM "idempotency_key"');
    expect(rows).toHaveLength(0);
  });

  it('ignores the header on routes without @Idempotent() (AC18)', async () => {
    const member = await insertUser(dataSource, { email: 'member@example.com' });
    const key = randomUUID();
    const update = (body: Record<string, unknown>) =>
      request(server())
        .put(
          `/api/v1/${USER_ENDPOINTS.CONTROLLER_PATH}/${USER_ENDPOINTS.ADMIN_UPDATE.replace(':id', String(member.id))}`
        )
        .set('Authorization', `Bearer ${adminToken}`)
        .set('Idempotency-Key', key)
        .send(body);

    await update({ name: 'First Name' }).expect(200);
    await update({ name: 'Second Name' }).expect(200);

    const [row] = await dataSource.query<{ name: string }[]>('SELECT name FROM "users" WHERE id = $1', [member.id]);
    expect(row.name).toBe('Second Name');
  });

  it('runs a request without the header as usual', async () => {
    await createUser(newUser).expect(201);
    await createUser(newUser).expect(409);
  });

  it('rejects a key that is not a UUID with 400 IDEMPOTENCY-003', async () => {
    const response = await createUser(newUser, 'not-a-uuid').expect(400);

    expect(response.body).toMatchObject({ errorCode: 'IDEMPOTENCY-003' });
  });

  it('releases the key when the handler fails, so the client can retry with it', async () => {
    const key = randomUUID();
    const existing = await insertUser(dataSource, { email: newUser.email });
    await createUser(newUser, key).expect(409);
    await dataSource.query('DELETE FROM "users" WHERE id = $1', [existing.id]);

    await createUser(newUser, key).expect(201);

    expect(await countUsers(newUser.email)).toBe(1);
  });

  it('never stores the password header nor anything derived from it', async () => {
    await createUser(newUser, randomUUID()).expect(201);

    const rows = await dataSource.query<unknown[]>('SELECT * FROM "idempotency_key"');
    expect(JSON.stringify(rows)).not.toContain(base64(TEST_PASSWORD));
    expect(JSON.stringify(rows)).not.toContain(TEST_PASSWORD);
  });
});
