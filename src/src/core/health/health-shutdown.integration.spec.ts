// libraries
import request from 'supertest';
import type { App } from 'supertest/types';
import { INestApplication } from '@nestjs/common';

// testing
import { createTestApp } from '../../testing/create-test-app';

// services
import { ShutdownService } from '../../common/service/shutdown.service';

// constant
import * as HEALTH_ENDPOINTS from './constants/health.endpoints.json';

describe('Health during a graceful shutdown (integration)', () => {
  let app: INestApplication;

  const server = () => app.getHttpServer() as App;

  beforeEach(async () => {
    ({ app } = await createTestApp());
  });

  afterEach(async () => {
    await app.close();
  });

  it('answers ready while running', async () => {
    await request(server()).get(`/api/v1/${HEALTH_ENDPOINTS.READY}`).expect(200);
  });

  it('turns /ready to 503 and keeps /health at 200 once the shutdown starts (AC8)', async () => {
    await app.get(ShutdownService).beforeApplicationShutdown('SIGTERM');

    const ready = await request(server()).get(`/api/v1/${HEALTH_ENDPOINTS.READY}`).expect(503);
    expect(ready.body).toMatchObject({ status: 'shutting-down' });
    await request(server()).get(`/api/v1/${HEALTH_ENDPOINTS.HEALTH}`).expect(200);
  });
});
