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
import * as USER_ADMINISTRATION_ENDPOINTS from '../../core/user-administration/constants/user-administration.endpoints.json';

interface ValidationBody {
  statusCode: number;
  errorCode: string;
  message: string;
  details: { field: string; constraint: string; message: string }[];
}

const base64 = (value: string) => Buffer.from(value).toString('base64');
const createUserUrl = `/api/v1/${USER_ADMINISTRATION_ENDPOINTS.CONTROLLER_PATH}/${USER_ADMINISTRATION_ENDPOINTS.CREATE_USER}`;

describe('Validation errors (integration)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let resetRateLimits: () => void;
  let adminToken: string;

  const server = () => app.getHttpServer() as App;

  const createUser = (body: Record<string, unknown>, language?: string) => {
    const call = request(server()).post(createUserUrl).set('Authorization', `Bearer ${adminToken}`);
    return (language ? call.set('Accept-Language', language) : call).send(body);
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
    const login = await request(server())
      .post(`/api/v1/${AUTH_ENDPOINTS.CONTROLLER_PATH}/${AUTH_ENDPOINTS.LOGIN}`)
      .set('credential-auth', base64(TEST_PASSWORD))
      .send({ email: admin.email });
    adminToken = (login.body as { token: string }).token;
  });

  it('answers VALIDATION-001 with the field, the constraint and a Spanish message (AC1)', async () => {
    const response = await createUser({ name: 'Grace Hopper', nickName: 'grace', email: 'x', roleId: 2 }, 'es').expect(
      400
    );
    const body = response.body as ValidationBody;

    expect(body).toMatchObject({ statusCode: 400, errorCode: 'VALIDATION-001', message: 'Datos inválidos.' });
    expect(body.details).toContainEqual({
      field: 'email',
      constraint: 'isEmail',
      message: 'email debe ser un correo electrónico válido.',
    });
  });

  it('answers in English by default', async () => {
    const response = await createUser({ name: 'Grace Hopper', nickName: 'grace', email: 'x', roleId: 2 }).expect(400);
    const body = response.body as ValidationBody;

    expect(body.message).toBe('Invalid data.');
    expect(body.details).toContainEqual({
      field: 'email',
      constraint: 'isEmail',
      message: 'email must be a valid email address.',
    });
  });

  it('reports nested fields with the dotted path (AC2)', async () => {
    const response = await request(server())
      .put(`/api/v1/permissions-administration/users/1`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ roleId: 1, overrides: [{ permissionId: 0, effect: 'maybe' }] })
      .expect(400);

    expect((response.body as ValidationBody).details.map((detail) => detail.field).sort()).toEqual([
      'overrides.0.effect',
      'overrides.0.permissionId',
    ]);
  });

  it('reports unknown properties as whitelistValidation (AC4)', async () => {
    const response = await createUser(
      { name: 'Grace Hopper', nickName: 'grace', email: 'grace@example.com', roleId: 2, isAdmin: true },
      'es'
    ).expect(400);

    expect((response.body as ValidationBody).details).toContainEqual(
      expect.objectContaining({ field: 'isAdmin', constraint: 'whitelistValidation' })
    );
  });

  it('never echoes the submitted values back', async () => {
    const response = await createUser({
      name: 'Grace Hopper',
      nickName: 'grace',
      email: 'secret-typo',
      roleId: 2,
    }).expect(400);

    expect(JSON.stringify(response.body)).not.toContain('secret-typo');
  });
});
