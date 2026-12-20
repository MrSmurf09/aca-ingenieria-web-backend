// libraries
import request from 'supertest';
import type { App } from 'supertest/types';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';

// testing
import { createTestApp, resetDatabase } from '../../testing/create-test-app';

// services
import { MaintenanceService } from './maintenance.service';

// constants
import { MAINTENANCE_BYPASS_SECRET_KEY, MAINTENANCE_KEY } from './constants/maintenance.constants';
import * as CONSTANTS_GLOBAL_HEADERS from '../../common/constants/global/headers.json';

const BYPASS_SECRET = 'an-integration-bypass-secret-of-32+chars'; // pragma: allowlist secret
// Any route behind authentication: open API answers 401 to an anonymous client, closed API answers 503.
const PROTECTED_ROUTE = '/api/v1/permissions-resolver/me';

describe('Maintenance mode (integration)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let maintenanceService: MaintenanceService;
  const previousSecret = process.env[MAINTENANCE_BYPASS_SECRET_KEY];

  // What an operator does by hand, plus forgetting the cache so the test does not wait for the window to pass.
  const setSwitch = async (status: boolean, value: string | null = null) => {
    await dataSource.query(
      'INSERT INTO "system_constants" ("key", "name", "status", "value") VALUES ($1, $1, $2, $3) ' +
        'ON CONFLICT ("key") DO UPDATE SET "status" = EXCLUDED."status", "value" = EXCLUDED."value"',
      [MAINTENANCE_KEY, status, value]
    );
    maintenanceService.resetCache();
  };

  beforeAll(async () => {
    process.env[MAINTENANCE_BYPASS_SECRET_KEY] = BYPASS_SECRET;
    ({ app, dataSource } = await createTestApp());
    maintenanceService = app.get(MaintenanceService);
  });

  afterAll(async () => {
    if (previousSecret === undefined) delete process.env[MAINTENANCE_BYPASS_SECRET_KEY];
    else process.env[MAINTENANCE_BYPASS_SECRET_KEY] = previousSecret;
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
    maintenanceService.resetCache();
  });

  it('leaves the API open when there is no row', async () => {
    await request(app.getHttpServer() as App)
      .get(PROTECTED_ROUTE)
      .expect(401);
  });

  it('leaves the API open when the row is inactive', async () => {
    await setSwitch(false);

    await request(app.getHttpServer() as App)
      .get(PROTECTED_ROUTE)
      .expect(401);
  });

  it('closes the API with 503, the code, Retry-After and the language of the request', async () => {
    await setSwitch(true, '120');

    const response = await request(app.getHttpServer() as App)
      .get(PROTECTED_ROUTE)
      .set('Accept-Language', 'es')
      .expect(503);

    expect(response.headers['retry-after']).toBe('120');
    expect(response.body).toMatchObject({
      statusCode: 503,
      errorCode: 'MAINTENANCE-001',
      message: 'La plataforma está en mantenimiento. Inténtalo de nuevo más tarde.',
    });
  });

  it('uses the default Retry-After when the row has no value', async () => {
    await setSwitch(true);

    const response = await request(app.getHttpServer() as App)
      .get(PROTECTED_ROUTE)
      .expect(503);

    expect(response.headers['retry-after']).toBe('300');
  });

  it('does not store a log_error row for the blocked requests', async () => {
    await setSwitch(true);

    await request(app.getHttpServer() as App)
      .get(PROTECTED_ROUTE)
      .expect(503);
    await request(app.getHttpServer() as App)
      .get(PROTECTED_ROUTE)
      .expect(503);

    const rows = await dataSource.query<{ total: string }[]>('SELECT COUNT(*) AS total FROM "log_error"');
    expect(rows[0].total).toBe('0');
  });

  it('keeps /health and /ready answering', async () => {
    await setSwitch(true);

    await request(app.getHttpServer() as App)
      .get('/api/v1/health')
      .expect(200);
    await request(app.getHttpServer() as App)
      .get('/api/v1/ready')
      .expect(200);
  });

  it('lets the request through with the bypass header and closes it with a wrong one', async () => {
    await setSwitch(true);
    const header = CONSTANTS_GLOBAL_HEADERS.maintenanceBypass;

    await request(app.getHttpServer() as App)
      .get(PROTECTED_ROUTE)
      .set(header, BYPASS_SECRET)
      .expect(401);
    await request(app.getHttpServer() as App)
      .get(PROTECTED_ROUTE)
      .set(header, 'not-the-secret')
      .expect(503);
  });

  it('opens the API again when the row is deactivated', async () => {
    await setSwitch(true);
    await request(app.getHttpServer() as App)
      .get(PROTECTED_ROUTE)
      .expect(503);

    await setSwitch(false);

    await request(app.getHttpServer() as App)
      .get(PROTECTED_ROUTE)
      .expect(401);
  });
});
