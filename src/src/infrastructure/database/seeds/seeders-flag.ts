// libraries
import { DataSource } from 'typeorm';

export const SEEDERS_ACTIVE_KEY = 'SEEDERS_ACTIVE';
// Separate flag from SEEDERS_ACTIVE: the catalog (workspace/action/permission/role) is structural
// reference data that must reach every environment, unlike SEEDERS_ACTIVE's users (local only).
// Keeping them independent means adding a new workspace later never re-triggers the user seed in
// qa/production just because its flag got reactivated.
export const CATALOG_SEEDERS_ACTIVE_KEY = 'CATALOG_SEEDERS_ACTIVE';

// Kill switch stored in `system_constants`. Only an explicit `status = false` blocks the seeders:
// a missing row (fresh database, flag never set) or `status = true` both mean "run".
export async function shouldRunSeeders(dataSource: DataSource, flagKey: string = SEEDERS_ACTIVE_KEY): Promise<boolean> {
  const rows = await dataSource.query<{ status: unknown }[]>(
    'SELECT "status" FROM "system_constants" WHERE "key" = $1',
    [flagKey]
  );

  if (rows.length === 0) return true;

  return Boolean(rows[0]?.status);
}

// Turns the flag off once the corresponding seeder finished. A failed run never reaches this call,
// so the flag stays active and the next start retries. To run it again set `status = true`.
export async function disableSeedersFlag(
  dataSource: DataSource,
  flagKey: string = SEEDERS_ACTIVE_KEY,
  description: string = 'Enables/disables the seeders (see seeds/run.ts). status = false is the only value that stops them.'
): Promise<void> {
  await dataSource.query(
    'INSERT INTO "system_constants" ("key", "name", "description", "status") VALUES ($1, $2, $3, $4) ' +
      'ON CONFLICT ("key") DO UPDATE SET "status" = EXCLUDED."status"',
    [flagKey, flagKey, description, false]
  );
}
