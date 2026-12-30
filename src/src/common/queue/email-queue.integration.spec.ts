// libraries
import request from 'supertest';
import type { App } from 'supertest/types';
import { INestApplication, Logger } from '@nestjs/common';
import { getQueueToken } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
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

// constants
import { EMAIL_JOB_ATTEMPTS, EMAIL_QUEUE } from '../constants/global/queue.constants';
import * as AUTH_ENDPOINTS from '../../core/authentication/constants/authentication.endpoints.json';
import * as USER_ADMINISTRATION_ENDPOINTS from '../../core/user-administration/constants/user-administration.endpoints.json';

// services
import { NodemailerService } from '../service/nodemailer.service';

const base64 = (value: string) => Buffer.from(value).toString('base64');
const authUrl = (route: string) => `/api/v1/${AUTH_ENDPOINTS.CONTROLLER_PATH}/${route}`;
const userUrl = (route: string) => `/api/v1/${USER_ADMINISTRATION_ENDPOINTS.CONTROLLER_PATH}/${route}`;

describe('Email queue (integration)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let sentEmails: TestEmail[];
  let resetRateLimits: () => void;
  let queue: Queue;

  const server = () => app.getHttpServer() as App;

  beforeAll(async () => {
    ({ app, dataSource, sentEmails, resetRateLimits } = await createTestApp());
    queue = app.get<Queue>(getQueueToken(EMAIL_QUEUE));
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await queue.resume();
    await queue.obliterate({ force: true });
    await resetDatabase(dataSource);
    sentEmails.length = 0;
    resetRateLimits();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const adminToken = async (): Promise<string> => {
    await seedCatalog(dataSource);
    const admin = await insertUser(dataSource, { email: 'admin@example.com' });
    await setUserRole(dataSource, admin.id, 'admin');
    const response = await request(server())
      .post(authUrl(AUTH_ENDPOINTS.LOGIN))
      .set('credential-auth', base64(TEST_PASSWORD))
      .send({ email: admin.email })
      .expect(201);
    return (response.body as { token: string }).token;
  };

  const createUser = (token: string, email: string) =>
    request(server())
      .post(userUrl(USER_ADMINISTRATION_ENDPOINTS.CREATE_USER))
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ name: 'Grace Hopper', nickName: 'grace', email, roleId: 2 });

  const requestCode = (email: string) => request(server()).post(authUrl(AUTH_ENDPOINTS.VALIDATE_EMAIL)).send({ email });

  it('answers before the welcome email is sent and sends it from the queue (AC1)', async () => {
    const token = await adminToken();
    await queue.pause();

    await createUser(token, 'grace@example.com').expect(201);

    const jobs = await queue.getJobs(['wait']);
    expect(jobs.map((job) => job.name)).toEqual(['welcome']);
    expect(sentEmails).toHaveLength(0);

    await queue.resume();
    await vi.waitFor(() => expect(sentEmails.map((email) => email.to)).toEqual(['grace@example.com']));
  });

  it('enqueues the verification code without leaking it into the job name, id or logs (AC2)', async () => {
    const user = await insertUser(dataSource);
    const logged: string[] = [];
    for (const method of ['log', 'error', 'warn', 'debug', 'verbose'] as const) {
      vi.spyOn(Logger.prototype, method).mockImplementation((...args: unknown[]) => {
        logged.push(JSON.stringify(args));
      });
    }
    await queue.pause();

    await requestCode(user.email).expect(201);

    // The code is enqueued right after the answer, not before it.
    await vi.waitFor(async () => expect(await queue.getJobs(['wait'])).toHaveLength(1));
    const [job] = await queue.getJobs(['wait']);
    expect(job.name).toBe('send-verification-code');
    await queue.resume();
    await vi.waitFor(() => expect(sentEmails).toHaveLength(1));
    const { code } = JSON.parse(sentEmails[0].html) as { code: string };

    expect(job.name).not.toContain(code);
    expect(job.id).not.toContain(code);
    expect(logged.join('\n')).not.toContain(code);
  });

  it('retries a failing send with backoff and marks the job failed after the last attempt (AC3)', async () => {
    const user = await insertUser(dataSource);
    const send = vi.spyOn(app.get(NodemailerService), 'sendEmail').mockRejectedValue(new Error('smtp down'));
    const errors = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    await requestCode(user.email).expect(201);

    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(EMAIL_JOB_ATTEMPTS), { timeout: 10_000 });
    await vi.waitFor(async () => expect(await queue.getFailedCount()).toBe(1), { timeout: 10_000 });
    expect(errors).toHaveBeenCalled();
    expect(JSON.stringify(errors.mock.calls)).not.toContain(user.email);
    // The failed job stays for diagnosis, but the code it carried is gone.
    await vi.waitFor(async () => {
      const [failed] = await queue.getFailed();
      expect((failed?.data as { params?: unknown } | undefined)?.params).toEqual({});
    });
  });

  it('skips a verification code that expired while the job waited', async () => {
    const send = vi.spyOn(app.get(NodemailerService), 'sendEmail');
    await queue.add(
      'send-verification-code',
      { version: 1, to: 'late@example.com', params: { code: '123456' }, expiresAt: Date.now() - 1000 },
      { attempts: EMAIL_JOB_ATTEMPTS }
    );

    await vi.waitFor(async () => expect(await queue.getCompletedCount()).toBe(1));
    expect(send).not.toHaveBeenCalled();
  });

  it('still answers when Redis is unavailable on enqueue and logs the error (AC4)', async () => {
    const user = await insertUser(dataSource);
    vi.spyOn(queue, 'add').mockRejectedValue(new Error('connect ECONNREFUSED 10.0.0.6:6379'));
    const errors = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    const response = await requestCode(user.email).expect(201);

    expect(Object.keys(response.body as object)).toEqual(['credential']);
    await vi.waitFor(() => expect(errors).toHaveBeenCalled());
    expect(sentEmails).toHaveLength(0);
  });
});
