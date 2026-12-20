// libraries
import request from 'supertest';
import type { App } from 'supertest/types';
import { INestApplication } from '@nestjs/common';

// testing
import { createTestApp } from '../../testing/create-test-app';

// config
import { parseCorsOrigins } from './http-security.config';

const ALLOWED_ORIGIN = 'https://app.example.com';

describe('HTTP security (integration)', () => {
  let app: INestApplication;
  let previousOrigins: string | undefined;

  beforeAll(async () => {
    previousOrigins = process.env.CORS_ORIGINS;
    process.env.CORS_ORIGINS = `${ALLOWED_ORIGIN}, https://admin.example.com`;
    ({ app } = await createTestApp());
  });

  afterAll(async () => {
    await app.close();
    if (previousOrigins === undefined) delete process.env.CORS_ORIGINS;
    else process.env.CORS_ORIGINS = previousOrigins;
  });

  it('sends the security headers and does not reveal the framework', async () => {
    const response = await request(app.getHttpServer() as App).get('/api/v1/health');

    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['strict-transport-security']).toContain('max-age=');
    expect(response.headers['content-security-policy']).toContain("default-src 'none'");
    expect(response.headers['referrer-policy']).toBe('no-referrer');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('allows a configured origin and exposes the request id', async () => {
    const response = await request(app.getHttpServer() as App)
      .get('/api/v1/health')
      .set('Origin', ALLOWED_ORIGIN);

    expect(response.headers['access-control-allow-origin']).toBe(ALLOWED_ORIGIN);
    expect(response.headers['access-control-expose-headers']).toContain('x-request-id');
  });

  it('does not allow an origin outside the list', async () => {
    const response = await request(app.getHttpServer() as App)
      .get('/api/v1/health')
      .set('Origin', 'https://evil.example.com');

    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('rejects a body above the limit with 413', async () => {
    await request(app.getHttpServer() as App)
      .post('/api/v1/authentication/login')
      .send({ filler: 'x'.repeat(2 * 1024 * 1024) })
      .expect(413);
  });

  it('answers 400 (not 500) to a malformed JSON body', async () => {
    await request(app.getHttpServer() as App)
      .post('/api/v1/authentication/login')
      .set('Content-Type', 'application/json')
      .send('{"broken":')
      .expect(400);
  });
});

describe('parseCorsOrigins', () => {
  it('splits, trims and drops empty entries', () => {
    expect(parseCorsOrigins(' https://a.com , ,https://b.com ')).toEqual(['https://a.com', 'https://b.com']);
  });

  it('returns an empty list when the variable is missing', () => {
    expect(parseCorsOrigins(undefined)).toEqual([]);
    expect(parseCorsOrigins('')).toEqual([]);
  });
});
