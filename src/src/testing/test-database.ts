// libraries
import { randomBytes } from 'crypto';

// testing
import { getTestRedisUrl } from './test-redis';

export interface TestDatabaseConfig {
  host: string;
  port: number;
  username: string;
  password: string;
  database: string;
}

// Defaults match compose.local.yaml (the PostgreSQL service of `mise run dev`), but with its own database so the
// development data is never touched. Override any value with TEST_DB_HOST, TEST_DB_PORT, TEST_DB_USER,
// TEST_DB_PASSWORD or TEST_DB_NAME (e.g. in CI).
export function getTestDatabaseConfig(): TestDatabaseConfig {
  const config = {
    host: process.env.TEST_DB_HOST ?? 'localhost',
    port: Number(process.env.TEST_DB_PORT ?? 5317),
    username: process.env.TEST_DB_USER ?? 'base_db_user',
    password: process.env.TEST_DB_PASSWORD ?? 'root',
    database: process.env.TEST_DB_NAME ?? 'base_db_test',
  };

  // The integration suite empties tables: it must never point at a database that is not meant for tests.
  if (!/_test$/.test(config.database)) {
    throw new Error(`The test database name must end with "_test" (received: ${config.database}).`);
  }
  return config;
}

// Environment the application reads while the integration tests run. Secrets are generated per run.
export function applyTestEnvironment(): void {
  const database = getTestDatabaseConfig();
  Object.assign(process.env, {
    APP_ENV: 'local',
    HOST_DB: database.host,
    PORT_DB: String(database.port),
    USER_NAME_DB: database.username,
    PASSWORD_DB: database.password,
    NAME_DB: database.database,
    REDIS_URL: getTestRedisUrl(),
    SECRET_KEY: process.env.SECRET_KEY ?? randomBytes(32).toString('hex'),
    SESSION_SECRET: randomBytes(16).toString('hex'),
    // Key of the two-step verification secrets (MFA_ENABLED stays off; the suites that need it switch it on).
    MFA_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
    // No wait between /ready turning 503 and the server closing: tests close the app many times.
    SHUTDOWN_DRAIN_DELAY_MS: '0',
    // The email queue retries with exponential backoff: 10 ms instead of 2 s keeps the failure tests fast.
    EMAIL_BACKOFF_DELAY_MS: '10',
    // Never used (the suites replace the storage), but the module asks for them at startup.
    S3_BUCKET: 'test-bucket',
    S3_REGION: 'us-east-1',
  });
}
