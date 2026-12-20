// libraries
import { randomUUID } from 'crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import Redis from 'ioredis';

// testing
import {
  TEST_PASSWORD,
  createTestApp,
  insertUser,
  resetDatabase,
  seedCatalog,
  setUserRole,
} from '../../testing/create-test-app';

// constants
import { REDIS_CLIENT } from '../constants/global/redis.constants';
import * as AUTH_ENDPOINTS from '../../core/authentication/constants/authentication.endpoints.json';
import * as USER_ADMINISTRATION_ENDPOINTS from '../../core/user-administration/constants/user-administration.endpoints.json';

const base64 = (value: string) => Buffer.from(value).toString('base64');
const createUserUrl = `/api/v1/${USER_ADMINISTRATION_ENDPOINTS.CONTROLLER_PATH}/${USER_ADMINISTRATION_ENDPOINTS.CREATE_USER}`;
const newUser = { name: 'Grace Hopper', nickName: 'grace', email: 'grace@example.com', roleId: 2 };

// The same behavior as idempotency.integration.spec.ts, with IDEMPOTENCY_STORE_DRIVER=redis.
describe('Idempotency-Key on the Redis driver (integration)', () => {
  const originalDriver = process.env.IDEMPOTENCY_STORE_DRIVER;
  let app: INestApplication;
  let dataSource: DataSource;
  let redis: Redis;
  let adminId: number;
  let adminToken: string;

  const server = () => app.getHttpServer() as App;

  const createUser = (body: Record<string, unknown>, key: string) =>
    request(server())
      .post(createUserUrl)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', key)
      .send(body);

  const countUsers = async (email: string): Promise<number> =>
    Number(
      (await dataSource.query<{ count: string }[]>('SELECT count(*) FROM "users" WHERE email = $1', [email]))[0].count
    );

  beforeAll(async () => {
    process.env.IDEMPOTENCY_STORE_DRIVER = 'redis';
    ({ app, dataSource } = await createTestApp());
    redis = app.get<Redis>(REDIS_CLIENT);
  });

  afterAll(async () => {
    await app.close();
    if (originalDriver === undefined) delete process.env.IDEMPOTENCY_STORE_DRIVER;
    else process.env.IDEMPOTENCY_STORE_DRIVER = originalDriver;
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
    await seedCatalog(dataSource);
    const admin = await insertUser(dataSource, { email: 'admin@example.com' });
    await setUserRole(dataSource, admin.id, 'admin');
    adminId = admin.id;
    const login = await request(server())
      .post(`/api/v1/${AUTH_ENDPOINTS.CONTROLLER_PATH}/${AUTH_ENDPOINTS.LOGIN}`)
      .set('credential-auth', base64(TEST_PASSWORD))
      .send({ email: admin.email })
      .expect(201);
    adminToken = (login.body as { token: string }).token;
  });

  it('runs the handler once, replays the answer, and stores the key in Redis, not in PostgreSQL', async () => {
    const key = randomUUID();

    const first = await createUser(newUser, key).expect(201);
    const second = await createUser(newUser, key).expect(201);

    expect(second.body).toEqual({ id: (first.body as { id: number }).id, temporaryPassword: null });
    expect(await countUsers(newUser.email)).toBe(1);
    expect(await redis.exists(`idempotency:${adminId}:${key}`)).toBe(1);
    const rows = await dataSource.query<{ count: string }[]>('SELECT count(*) FROM "idempotency_key"');
    expect(Number(rows[0].count)).toBe(0);
  });

  it('answers 422 IDEMPOTENCY-001 for the same key with a different body', async () => {
    const key = randomUUID();
    await createUser(newUser, key).expect(201);

    const response = await createUser({ ...newUser, email: 'other@example.com' }, key).expect(422);

    expect(response.body).toMatchObject({ errorCode: 'IDEMPOTENCY-001' });
  });

  it('releases the key when the handler fails, so the client can retry with it', async () => {
    const key = randomUUID();
    await createUser({ ...newUser, email: 'not-an-email' }, key).expect(400);

    expect(await redis.exists(`idempotency:${adminId}:${key}`)).toBe(0);
    await createUser(newUser, key).expect(201);
  });
});
