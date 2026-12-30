// libraries
import request from 'supertest';
import type { App } from 'supertest/types';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';

// testing
import { TEST_PASSWORD, createTestApp, insertUser, resetDatabase } from '../../testing/create-test-app';

// constant
import * as AUTH_ENDPOINTS from '../../core/authentication/constants/authentication.endpoints.json';
import * as USER_ENDPOINTS from './constants/user.endpoints.json';

const base64 = (value: string) => Buffer.from(value).toString('base64');
const authUrl = (route: string) => `/api/v1/${AUTH_ENDPOINTS.CONTROLLER_PATH}/${route}`;
const userUrl = (route: string) => `/api/v1/${USER_ENDPOINTS.CONTROLLER_PATH}/${route}`;

describe('User self-service (integration)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let resetRateLimits: () => void;

  const server = () => app.getHttpServer() as App;

  const login = async (email: string, password = TEST_PASSWORD) =>
    request(server()).post(authUrl(AUTH_ENDPOINTS.LOGIN)).set('credential-auth', base64(password)).send({ email });

  const tokenFor = async (email: string): Promise<string> => {
    const response = await login(email);
    expect(response.status).toBe(201);
    return (response.body as { token: string }).token;
  };

  beforeAll(async () => {
    ({ app, dataSource, resetRateLimits } = await createTestApp());
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
    resetRateLimits();
  });

  describe('GET /user/me', () => {
    it("returns the caller's own profile without sensitive data", async () => {
      const { id, email } = await insertUser(dataSource);
      const token = await tokenFor(email);

      const response = await request(server())
        .get(userUrl(USER_ENDPOINTS.ME))
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body).toEqual({
        id,
        name: 'Ada Lovelace',
        nickName: email.split('@')[0],
        email,
        isState: true,
        roleKey: null,
        roleLabel: null,
        avatarFileId: null,
        pendingActivation: false,
      });
      expect(response.body).not.toHaveProperty('password');
      expect(response.body).not.toHaveProperty('failedLoginAttempts');
    });

    it('needs an access token', async () => {
      await request(server()).get(userUrl(USER_ENDPOINTS.ME)).expect(401);
    });
  });

  describe('PUT /user/update-user', () => {
    it('updates the basic data of the caller', async () => {
      const { email } = await insertUser(dataSource);
      const token = await tokenFor(email);

      await request(server())
        .put(userUrl(USER_ENDPOINTS.UPDATE_USER))
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Augusta Ada King' })
        .expect(200);

      const me = await request(server()).get(userUrl(USER_ENDPOINTS.ME)).set('Authorization', `Bearer ${token}`);
      expect((me.body as { name: string }).name).toBe('Augusta Ada King');
    });

    // Regression (user-roles-permissions spec, Flow 23): a credential-auth header used to set a new
    // password here without the current one, without the lockout and without closing sessions.
    it('ignores a credential-auth header: the password does not change', async () => {
      const { email } = await insertUser(dataSource);
      const token = await tokenFor(email);

      await request(server())
        .put(userUrl(USER_ENDPOINTS.UPDATE_USER))
        .set('Authorization', `Bearer ${token}`)
        .set('credential-auth', base64('Stolen-Password-9*'))
        .send({ name: 'Ada' })
        .expect(200);

      expect((await login(email, 'Stolen-Password-9*')).text).toBe('false');
      expect((await login(email)).body).toHaveProperty('token');
    });

    it('rejects a password in the body', async () => {
      const { email } = await insertUser(dataSource);
      const token = await tokenFor(email);

      await request(server())
        .put(userUrl(USER_ENDPOINTS.UPDATE_USER))
        .set('Authorization', `Bearer ${token}`)
        .send({ password: 'Stolen-Password-9*' })
        .expect(400);
    });
  });
});
