/**
 * Runs every seeder for the environment given by `APP_ENV` (local | qa | production).
 * Usage:
 *   APP_ENV=local node --run seed:local   (ts-node against src/)
 *   APP_ENV=production node --run seed    (plain node against dist/, matches the production image)
 *
 * Migrations are the same in every environment (schema only). The DATA each seeder applies is
 * what changes: each seeder has a `*.{local,qa,prod}.data.ts` set and this file picks the right one.
 *
 * Two independent kill switches in `system_constants`:
 *   - CATALOG_SEEDERS_ACTIVE gates the catalog seed (workspace/action/permission/role) — identical
 *     data in every environment, runs first since the user seed resolves roleKey against it.
 *   - SEEDERS_ACTIVE gates the user seed — local-only data (the `@example.com` team), kept
 *     independent so adding a new workspace later never re-triggers the user seed in qa/production.
 * Each flag works the same way: a missing row or `status = true` means "run"; only an explicit
 * `status = false` stops it, set automatically once that seeder finishes. To run one again:
 * `UPDATE system_constants SET status = true WHERE "key" = 'CATALOG_SEEDERS_ACTIVE' (or 'SEEDERS_ACTIVE')`.
 */
import { AppDataSource } from '../data-source';

import { SeedEnv } from './seeds.types';
import { clearPermissionsCache } from './clear-permissions-cache';
import { CATALOG_SEEDERS_ACTIVE_KEY, SEEDERS_ACTIVE_KEY, disableSeedersFlag, shouldRunSeeders } from './seeders-flag';
import { runCatalogSeed } from './catalog/catalog-seed.runner';
import { runUserSeed } from './user/user-seed.runner';
import { userLocalSeed } from './user/user.local.data';
import { userQaSeed } from './user/user.qa.data';
import { userProdSeed } from './user/user.prod.data';

function resolveEnv(): SeedEnv {
  const raw = process.env.APP_ENV;
  const normalized = raw === 'prod' ? 'production' : raw;
  if (normalized === 'local' || normalized === 'qa' || normalized === 'production') {
    return normalized;
  }
  throw new Error(`APP_ENV must be "local" | "qa" | "production" (received: ${String(raw)}).`);
}

async function main(): Promise<void> {
  const env = resolveEnv();

  const dataSource = await AppDataSource.initialize();
  try {
    console.log(`[seed] Running seeders for APP_ENV="${env}"`);

    if (await shouldRunSeeders(dataSource, CATALOG_SEEDERS_ACTIVE_KEY)) {
      await runCatalogSeed(dataSource);
      await disableSeedersFlag(
        dataSource,
        CATALOG_SEEDERS_ACTIVE_KEY,
        'Enables/disables the workspace/action/permission/role catalog seed (see seeds/run.ts). status = false is the only value that stops it.'
      );
      console.log(`[seed] Catalog seed OK, ${CATALOG_SEEDERS_ACTIVE_KEY} set to false.`);
    } else {
      console.log(`[seed] ${CATALOG_SEEDERS_ACTIVE_KEY}=false -> catalog seed disabled, nothing to run.`);
    }

    if (await shouldRunSeeders(dataSource, SEEDERS_ACTIVE_KEY)) {
      const user = { local: userLocalSeed, qa: userQaSeed, production: userProdSeed }[env];
      await runUserSeed(dataSource, user, env);
      await disableSeedersFlag(dataSource, SEEDERS_ACTIVE_KEY);
      console.log(`[seed] User seed OK, ${SEEDERS_ACTIVE_KEY} set to false.`);
    } else {
      console.log(`[seed] ${SEEDERS_ACTIVE_KEY}=false -> user seed disabled, nothing to run.`);
    }
    await clearPermissionsCache();
  } finally {
    await dataSource.destroy();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
