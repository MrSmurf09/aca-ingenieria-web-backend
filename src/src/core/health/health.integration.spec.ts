// libraries
import request from 'supertest';
import type { App } from 'supertest/types';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import Redis from 'ioredis';

// testing
import { createTestApp } from '../../testing/create-test-app';

// constants
import { REDIS_CLIENT } from '../../common/constants/global/redis.constants';

describe('Health (integration)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let redis: Redis;

  beforeAll(async () => {
    ({ app, dataSource } = await createTestApp());
    redis = app.get<Redis>(REDIS_CLIENT);
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/health answers 200 without touching the database', async () => {
    const response = await request(app.getHttpServer() as App)
      .get('/api/v1/health')
      .expect(200);

    expect(response.body).toEqual({ status: 'ok' });
  });

  it('GET /api/v1/ready answers 200 when the database and Redis respond', async () => {
    const response = await request(app.getHttpServer() as App)
      .get('/api/v1/ready')
      .expect(200);

    expect(response.body).toEqual({ status: 'ready', database: 'up', redis: 'up' });
  });

  it('GET /api/v1/ready answers 503 without internal details when the database is down', async () => {
    const query = vi.spyOn(dataSource, 'query').mockRejectedValueOnce(new Error('connect ECONNREFUSED 10.0.0.5:5432'));

    const response = await request(app.getHttpServer() as App)
      .get('/api/v1/ready')
      .expect(503);

    expect(query).toHaveBeenCalledWith('SELECT 1');
    // The probe's own body, as Swagger documents it (the global error envelope would hide `database`).
    expect(response.body).toEqual({ status: 'unavailable', database: 'down', redis: 'up' });
    expect(JSON.stringify(response.body)).not.toContain('ECONNREFUSED');
    expect(JSON.stringify(response.body)).not.toContain('10.0.0.5');
  });

  it('GET /api/v1/ready answers 503 with redis: down when Redis does not answer PING (AC10)', async () => {
    vi.spyOn(redis, 'ping').mockRejectedValueOnce(new Error('connect ECONNREFUSED 10.0.0.6:6379'));

    const response = await request(app.getHttpServer() as App)
      .get('/api/v1/ready')
      .expect(503);

    expect(response.body).toEqual({ status: 'unavailable', database: 'up', redis: 'down' });
    expect(JSON.stringify(response.body)).not.toContain('10.0.0.6');
  });
});
