// libraries
import { DataSource } from 'typeorm';

// testing
import { createTestDataSource, resetDatabase } from '../../../testing/create-test-app';

// seeders
import { SEEDERS_ACTIVE_KEY, disableSeedersFlag, shouldRunSeeders } from './seeders-flag';
import { runUserSeed } from './user/user-seed.runner';

describe('Seeders (integration)', () => {
  let dataSource: DataSource;

  beforeAll(async () => {
    dataSource = await createTestDataSource();
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
  });

  describe('SEEDERS_ACTIVE flag', () => {
    it('runs the seeders on a fresh database (no row)', async () => {
      expect(await shouldRunSeeders(dataSource)).toBe(true);
    });

    it('stops the seeders once they finished', async () => {
      await disableSeedersFlag(dataSource);

      expect(await shouldRunSeeders(dataSource)).toBe(false);
    });

    it('disabling twice keeps a single row', async () => {
      await disableSeedersFlag(dataSource);
      await disableSeedersFlag(dataSource);

      const rows = await dataSource.query<unknown[]>('SELECT 1 FROM "system_constants" WHERE "key" = $1', [
        SEEDERS_ACTIVE_KEY,
      ]);
      expect(rows).toHaveLength(1);
    });

    it('runs again after status is set back to true', async () => {
      await disableSeedersFlag(dataSource);

      await dataSource.query('UPDATE "system_constants" SET "status" = true WHERE "key" = $1', [SEEDERS_ACTIVE_KEY]);

      expect(await shouldRunSeeders(dataSource)).toBe(true);
    });
  });

  describe('user seeder', () => {
    const seed = [
      {
        name: 'Ada Lovelace',
        nickName: 'ada.lovelace',
        email: 'ada@example.com',
        password: 'Seed-Password-1*',
        roleKey: 'member',
      },
      {
        name: 'Alan Turing',
        nickName: 'alan.turing',
        email: 'alan@example.com',
        password: 'Seed-Password-1*',
        roleKey: 'member',
      },
    ];

    beforeEach(async () => {
      vi.spyOn(console, 'log').mockImplementation(() => undefined);
      // runUserSeed resolves roleKey against the role table; the catalog seed is out of scope for
      // this suite, so insert the one role these fixtures reference directly.
      await dataSource.query('INSERT INTO "role" ("key", "label") VALUES ($1, $2)', ['member', 'Member']);
    });

    it('inserts the users with a hashed password', async () => {
      await runUserSeed(dataSource, seed, 'local');

      const rows = await dataSource.query<{ email: string; password: string }[]>(
        'SELECT "email", "password" FROM "users" ORDER BY id'
      );
      expect(rows.map((row) => row.email)).toEqual(['ada@example.com', 'alan@example.com']);
      expect(rows[0].password).toMatch(/^\$argon2/);
    });

    it('is idempotent: a second run neither duplicates nor rewrites the users', async () => {
      await runUserSeed(dataSource, seed, 'local');
      const before = await dataSource.query<{ password: string }[]>('SELECT "password" FROM "users" ORDER BY id');

      await runUserSeed(dataSource, seed, 'local');

      const after = await dataSource.query<{ password: string }[]>('SELECT "password" FROM "users" ORDER BY id');
      expect(after).toEqual(before);
    });
  });
});
