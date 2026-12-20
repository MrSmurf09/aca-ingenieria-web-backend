// libraries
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
  seedCatalog,
  setUserRole,
} from '../../testing/create-test-app';

// constant
import * as ENDPOINTS from './constants/authentication.endpoints.json';
import * as USER_ENDPOINTS from '../../repositories/user/constants/user.endpoints.json';

const base64 = (value: string) => Buffer.from(value).toString('base64');
const url = (route: string) => `/api/v1/${ENDPOINTS.CONTROLLER_PATH}/${route}`;
const listUsersUrl = `/api/v1/${USER_ENDPOINTS.CONTROLLER_PATH}/${USER_ENDPOINTS.LIST_USERS}`;
const meUrl = `/api/v1/${USER_ENDPOINTS.CONTROLLER_PATH}/${USER_ENDPOINTS.ME}`;
const NEW_PASSWORD = 'Brand-New-Password-7*'; // pragma: allowlist secret

interface Session {
  token: string;
  refreshToken: string;
  mustChangePassword: boolean;
}

describe('Forced password change (integration)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let sentEmails: TestEmail[];
  let resetRateLimits: () => void;

  const server = () => app.getHttpServer() as App;

  const login = async (email: string, password = TEST_PASSWORD): Promise<Session> => {
    const response = await request(server())
      .post(url(ENDPOINTS.LOGIN))
      .set('credential-auth', base64(password))
      .send({ email })
      .expect(201);
    return response.body as Session;
  };

  const loginWithCode = async (email: string): Promise<Session> => {
    const validation = await request(server()).post(url(ENDPOINTS.VALIDATE_EMAIL)).send({ email }).expect(201);
    const { credential } = validation.body as { credential: string };
    await vi.waitFor(() => expect(sentEmails.length).toBeGreaterThan(0));
    const { code } = JSON.parse(sentEmails[sentEmails.length - 1].html) as { code: string };
    const response = await request(server())
      .post(url(ENDPOINTS.VERIFICATION_CODE))
      .set('credential-identifier', credential)
      .send({ code })
      .expect(201);
    return response.body as Session;
  };

  // An administrator whose password is still the temporary one.
  const insertPendingAdmin = async (email = 'new.admin@example.com') => {
    const user = await insertUser(dataSource, { email });
    await setUserRole(dataSource, user.id, 'admin');
    await dataSource.query('UPDATE "users" SET "mustChangePassword" = true WHERE "id" = $1', [user.id]);
    return user;
  };

  beforeAll(async () => {
    ({ app, dataSource, sentEmails, resetRateLimits } = await createTestApp());
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
    await seedCatalog(dataSource);
    sentEmails.length = 0;
    resetRateLimits();
  });

  it('tells at login whether the password must be changed (AC6)', async () => {
    const pending = await insertPendingAdmin();
    const normal = await insertUser(dataSource, { email: 'normal@example.com' });

    expect((await login(pending.email)).mustChangePassword).toBe(true);
    expect((await login(normal.email)).mustChangePassword).toBe(false);
  });

  it('refuses every route but the allowed ones while the password is the temporary one (AC6)', async () => {
    const { email } = await insertPendingAdmin();
    const session = await login(email);

    const blocked = await request(server()).get(listUsersUrl).set('Authorization', `Bearer ${session.token}`);

    expect(blocked.status).toBe(403);
    expect((blocked.body as { errorCode: string }).errorCode).toBe('GLOBAL-005');
    await request(server()).get(meUrl).set('Authorization', `Bearer ${session.token}`).expect(200);
    await request(server())
      .get(url(ENDPOINTS.VALIDATE_SESSION))
      .set('Authorization', `Bearer ${session.token}`)
      .expect(200);
  });

  it('lets the user log out while pending (AC6)', async () => {
    const { email } = await insertPendingAdmin();
    const session = await login(email);

    await request(server())
      .post(url(ENDPOINTS.LOGOUT))
      .set('Authorization', `Bearer ${session.token}`)
      .send({ refreshToken: session.refreshToken })
      .expect(201);
  });

  it('clears the flag when the user changes the password, and every route opens (AC7)', async () => {
    const { email } = await insertPendingAdmin();
    const session = await login(email);

    await request(server())
      .post(url(ENDPOINTS.CHANGE_PASSWORD))
      .set('Authorization', `Bearer ${session.token}`)
      .set('credential-before-auth', base64(TEST_PASSWORD))
      .set('credential-auth', base64(NEW_PASSWORD))
      .expect(201);

    const next = await login(email, NEW_PASSWORD);
    expect(next.mustChangePassword).toBe(false);
    await request(server()).get(listUsersUrl).set('Authorization', `Bearer ${next.token}`).expect(200);
  });

  it('keeps the flag when the current password is wrong (AC7)', async () => {
    const { email } = await insertPendingAdmin();
    const session = await login(email);

    await request(server())
      .post(url(ENDPOINTS.CHANGE_PASSWORD))
      .set('Authorization', `Bearer ${session.token}`)
      .set('credential-before-auth', base64('not-the-password'))
      .set('credential-auth', base64(NEW_PASSWORD))
      .expect(201);

    expect((await login(email)).mustChangePassword).toBe(true);
  });

  it('clears the flag when the password is recovered with a verification code (AC7)', async () => {
    const { email } = await insertPendingAdmin();
    const session = await loginWithCode(email);

    await request(server())
      .post(url(ENDPOINTS.RECOVER_PASSWORD))
      .set('Authorization', `Bearer ${session.token}`)
      .set('credential-auth', base64(NEW_PASSWORD))
      .expect(201);

    expect((await login(email, NEW_PASSWORD)).mustChangePassword).toBe(false);
  });
});
