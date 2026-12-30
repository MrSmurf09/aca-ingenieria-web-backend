// libraries
import { INestApplication, Module, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import { ThrottlerStorage, ThrottlerStorageService } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import * as argon2 from 'argon2';

// modules
import { AppModule } from '../app.module';
import { DatabaseModule } from '../infrastructure/database/database.module';

// services
import { NodemailerService } from '../common/service/nodemailer.service';
import { FILE_STORAGE } from '../common/constants/global/storage.constants';
import { InMemoryFileStorage } from './in-memory-file-storage';

// testing
import { getTestDatabaseConfig } from './test-database';
import { clearTestActivationTokens, clearTestPermissionsCache, clearTestRecoveryFailures } from './test-redis';
import { ENTITIES_DIRECTORY, loadClasses } from './load-classes';

// seeders
import { runCatalogSeed } from '../infrastructure/database/seeds/catalog/catalog-seed.runner';

// config
import { applyApiVersioning } from '../common/config/api-versioning.config';
import { applyHttpSecurity, parseCorsOrigins } from '../common/config/http-security.config';

// validation
import { createValidationException } from '../common/validation/validation-exception.factory';

// middleware
import { RequestContextMiddleware } from '../common/middleware/request-context.middleware';

export interface TestEmail {
  to: string;
  subject: string;
  html: string;
}

export interface TestApp {
  app: INestApplication;
  dataSource: DataSource;
  // Emails the application tried to send. The mail server is the only thing replaced in the tests.
  sentEmails: TestEmail[];
  // Forgets the request counters so a test is not limited by the ones before it (rate limits are in memory).
  resetRateLimits: () => void;
}

// Same wiring as main.ts (prefix, validation, request context) over the real modules and the real database.
export async function createTestApp(): Promise<TestApp> {
  const sentEmails: TestEmail[] = [];

  const database = getTestDatabaseConfig();
  const entities = await loadClasses(ENTITIES_DIRECTORY, '.entity.ts');

  @Module({
    imports: [TypeOrmModule.forRoot({ type: 'postgres', ...database, entities, synchronize: false, retryAttempts: 0 })],
  })
  class TestDatabaseModule {}

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    // Same connection as DatabaseModule but with the entities already loaded and no retries (a wrong
    // configuration should fail at once, not after 30 seconds).
    .overrideModule(DatabaseModule)
    .useModule(TestDatabaseModule)
    .overrideProvider(FILE_STORAGE)
    .useValue(new InMemoryFileStorage())
    .overrideProvider(NodemailerService)
    .useValue({
      getHtmlTemplate: (_type: string, params: Record<string, string | number>) =>
        Promise.resolve({ template: JSON.stringify(params), subject: 'test' }),
      sendEmail: (to: string, subject: string, html: string) => {
        sentEmails.push({ to, subject, html });
        return Promise.resolve();
      },
    })
    .compile();

  const app = moduleRef.createNestApplication<NestExpressApplication>();
  applyHttpSecurity(app, parseCorsOrigins(process.env.CORS_ORIGINS));
  applyApiVersioning(app);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: createValidationException,
    })
  );
  const requestContext = new RequestContextMiddleware();
  app.use(requestContext.use.bind(requestContext));
  await app.init();

  const throttlerStorage = app.get<ThrottlerStorageService>(ThrottlerStorage);
  const resetRateLimits = () => {
    throttlerStorage.storage.clear();
    (throttlerStorage as unknown as { hitExpirations: Map<string, unknown> }).hitExpirations.clear();
  };

  return { app, dataSource: app.get(DataSource), sentEmails, resetRateLimits };
}

// For tests that need the database but not the HTTP layer (repositories, seeders).
export async function createTestDataSource(): Promise<DataSource> {
  const database = getTestDatabaseConfig();
  const entities = await loadClasses(ENTITIES_DIRECTORY, '.entity.ts');
  return new DataSource({ type: 'postgres', ...database, entities }).initialize();
}

export const TEST_PASSWORD = 'Test-Password-1*';

export async function insertUser(
  dataSource: DataSource,
  overrides: { email?: string; password?: string; isState?: boolean } = {}
): Promise<{ id: number; email: string; password: string }> {
  const email = overrides.email ?? 'ada.lovelace@example.com';
  const password = overrides.password ?? TEST_PASSWORD;
  const rows = await dataSource.query<{ id: number }[]>(
    'INSERT INTO "users" ("name", "nickName", "email", "password", "isState") VALUES ($1, $2, $3, $4, $5) RETURNING id',
    ['Ada Lovelace', email.split('@')[0], email, await argon2.hash(password), overrides.isState ?? true]
  );
  return { id: rows[0].id, email, password };
}

// The real catalog (workspaces, actions, permissions and the `admin`/`member` roles) of every environment.
export async function seedCatalog(dataSource: DataSource): Promise<void> {
  const log = console.log;
  console.log = () => undefined;
  try {
    await runCatalogSeed(dataSource);
  } finally {
    console.log = log;
  }
}

export async function setUserRole(dataSource: DataSource, userId: number, roleKey: string): Promise<void> {
  await dataSource.query('UPDATE "users" SET "roleId" = (SELECT "id" FROM "role" WHERE "key" = $1) WHERE "id" = $2', [
    roleKey,
    userId,
  ]);
  await clearTestPermissionsCache();
}

// `<workspaceKey>.<actionKey>` -> permission id, as the catalog seeder wrote it.
export async function roleIdOf(dataSource: DataSource, roleKey: string): Promise<number> {
  const rows = await dataSource.query<{ id: number }[]>('SELECT "id" FROM "role" WHERE "key" = $1', [roleKey]);
  if (!rows[0]) throw new Error(`Unknown role: ${roleKey}`);
  return rows[0].id;
}

export async function permissionIdOf(dataSource: DataSource, permissionKey: string): Promise<number> {
  const [workspaceKey, actionKey] = permissionKey.split('.');
  const rows = await dataSource.query<{ id: number }[]>(
    'SELECT p."id" FROM "permission" p JOIN "workspace" w ON w."id" = p."workspaceId" ' +
      'JOIN "action" a ON a."id" = p."actionId" WHERE w."key" = $1 AND a."key" = $2',
    [workspaceKey, actionKey]
  );
  if (!rows[0]) throw new Error(`Unknown permission: ${permissionKey}`);
  return rows[0].id;
}

export async function insertOverride(
  dataSource: DataSource,
  userId: number,
  permissionKey: string,
  effect: 'grant' | 'revoke'
): Promise<void> {
  await dataSource.query(
    'INSERT INTO "user_permission_override" ("userId", "permissionId", "effect") VALUES ($1, $2, $3)',
    [userId, await permissionIdOf(dataSource, permissionKey), effect]
  );
  await clearTestPermissionsCache();
}

// Children first (foreign keys). RESTART IDENTITY keeps ids predictable. Only ever runs on a `*_test` database.
export async function resetDatabase(dataSource: DataSource): Promise<void> {
  const name = (dataSource.options as { database?: string }).database ?? '';
  if (!name.endsWith('_test')) throw new Error(`Refusing to empty a database that is not a test one: ${name}`);
  await dataSource.query(
    'TRUNCATE TABLE "incident_comment", "incident", "reservation", "common_area", "visit", "apartment_resident", "apartment", "idempotency_key", "refresh_token", "code_sms", "log", "log_error", "users", "system_constants", ' +
      '"user_identity", "user_mfa", "mfa_recovery_code", ' +
      '"user_permission_override", "role_permission", "permission", "role", "action", "workspace" RESTART IDENTITY CASCADE'
  );
  // Ids restart from 1, so a cached entry of the previous test would belong to a different user.
  await clearTestPermissionsCache();
  await clearTestRecoveryFailures();
  await clearTestActivationTokens();
}
