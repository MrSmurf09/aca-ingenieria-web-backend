// libraries
import * as argon2 from 'argon2';
import { DataSource } from 'typeorm';

// constant
import * as IDENTITY_PROVIDERS from '../../../../common/constants/global/identity-providers.json';

// types
import { SeedEnv } from '../seeds.types';
import { UserSeedItem } from './user.types';

// Idempotent: a user is only inserted when its email does not exist yet, but the role is synced
// every run (so declaring a new roleKey here and re-running the seeder fixes an already-seeded
// user, instead of only applying to brand-new inserts).
export async function runUserSeed(dataSource: DataSource, seed: UserSeedItem[], env: SeedEnv): Promise<void> {
  for (const item of seed) {
    const roleId = await resolveRoleId(dataSource, item.roleKey);

    const existing = await dataSource.query<{ id: number }[]>('SELECT id FROM "users" WHERE "email" = $1', [
      item.email,
    ]);

    if (existing.length > 0) {
      await dataSource.query('UPDATE "users" SET "roleId" = $1 WHERE "id" = $2', [roleId, existing[0].id]);
      await ensurePasswordIdentity(dataSource, existing[0].id);
      console.log(`[seed][${env}] user ${item.email} already exists, role synced to "${item.roleKey}".`);
      continue;
    }

    const passwordHash = await argon2.hash(item.password);
    const [inserted] = await dataSource.query<{ id: number }[]>(
      'INSERT INTO "users" ("name", "nickName", "email", "password", "roleId") VALUES ($1, $2, $3, $4, $5) RETURNING "id"',
      [item.name, item.nickName, item.email, passwordHash, roleId]
    );
    await ensurePasswordIdentity(dataSource, inserted.id);
    console.log(`[seed][${env}] user ${item.email} inserted with role "${item.roleKey}".`);
  }
}

async function resolveRoleId(dataSource: DataSource, roleKey: string): Promise<number> {
  const [role] = await dataSource.query<{ id: number }[]>('SELECT id FROM "role" WHERE "key" = $1', [roleKey]);
  if (!role) throw new Error(`[seed] unknown roleKey "${roleKey}" — the catalog seed must run before the user seed.`);
  return role.id;
}

// Same row UserIdentityService.ensurePassword writes: a seeded account signs in with a password like any other.
async function ensurePasswordIdentity(dataSource: DataSource, userId: number): Promise<void> {
  await dataSource.query(
    'INSERT INTO "user_identity" ("userId", "provider", "providerUserId") VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
    [userId, IDENTITY_PROVIDERS.PASSWORD, String(userId)]
  );
}
