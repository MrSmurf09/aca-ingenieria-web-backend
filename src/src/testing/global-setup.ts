// libraries
import { Client } from 'pg';
import { DataSource } from 'typeorm';

// testing
import { getTestDatabaseConfig } from './test-database';
import { MIGRATIONS_DIRECTORY, loadClasses } from './load-classes';
import { flushTestRedis } from './test-redis';

// Runs once before the integration suite: creates the test database if it does not exist and applies the real
// migrations, so the tests run against the same schema as production. Also empties the Redis test database.
export default async function setup(): Promise<void> {
  await flushTestRedis();
  const config = getTestDatabaseConfig();

  const admin = new Client({
    host: config.host,
    port: config.port,
    user: config.username,
    password: config.password,
    database: 'postgres',
  });
  await admin.connect();
  try {
    const found = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [config.database]);
    if (found.rowCount === 0) await admin.query(`CREATE DATABASE "${config.database}"`);
  } finally {
    await admin.end();
  }

  const migrations = await loadClasses(MIGRATIONS_DIRECTORY, '.ts');

  const dataSource = new DataSource({
    type: 'postgres',
    ...config,
    migrations,
  });
  await dataSource.initialize();
  try {
    await dataSource.runMigrations();
  } finally {
    await dataSource.destroy();
  }
}
