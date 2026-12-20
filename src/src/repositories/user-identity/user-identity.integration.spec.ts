// libraries
import { DataSource } from 'typeorm';

// testing
import { createTestApp, insertUser, resetDatabase } from '../../testing/create-test-app';

// services
import { UserIdentityService } from './user-identity.service';

// migrations
import { CreateUserIdentityTable1793369570544 } from '../../infrastructure/database/migrations/1793369570544-CreateUserIdentityTable';

// constant
import * as IDENTITY_PROVIDERS from '../../common/constants/global/identity-providers.json';

interface IdentityRow {
  userId: number;
  provider: string;
  providerUserId: string;
}

describe('UserIdentity (integration)', () => {
  let close: () => Promise<void>;
  let dataSource: DataSource;
  let service: UserIdentityService;

  const identities = () =>
    dataSource.query<IdentityRow[]>(
      'SELECT "userId", "provider", "providerUserId" FROM "user_identity" ORDER BY "userId"'
    );

  beforeAll(async () => {
    const created = await createTestApp();
    dataSource = created.dataSource;
    service = created.app.get(UserIdentityService);
    close = () => created.app.close();
  });

  afterAll(async () => {
    await close();
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
  });

  describe('migration (AC1)', () => {
    const migration = new CreateUserIdentityTable1793369570544();

    // Runs up -> down -> up straight on the test database; the table is back at the end of every test.
    const runCycle = async (beforeUp: () => Promise<void>): Promise<void> => {
      const queryRunner = dataSource.createQueryRunner();
      try {
        await migration.down(queryRunner);
        await beforeUp();
        await migration.up(queryRunner);
      } finally {
        await queryRunner.release();
      }
    };

    it('creates one password identity per existing user, soft-deleted ones included', async () => {
      await runCycle(async () => {
        const first = await insertUser(dataSource, { email: 'one@example.com' });
        const second = await insertUser(dataSource, { email: 'two@example.com' });
        await dataSource.query('UPDATE "users" SET "deletedAt" = now() WHERE id = $1', [second.id]);
        expect(first.id).toBeGreaterThan(0);
      });

      const rows = await identities();
      expect(rows).toHaveLength(2);
      expect(rows.every((row) => row.provider === IDENTITY_PROVIDERS.PASSWORD)).toBe(true);
      expect(rows.map((row) => row.providerUserId)).toEqual(rows.map((row) => String(row.userId)));
    });

    it('does not duplicate identities when it runs a second time', async () => {
      await runCycle(async () => {
        await insertUser(dataSource);
      });
      const queryRunner = dataSource.createQueryRunner();
      try {
        await migration.up(queryRunner);
      } finally {
        await queryRunner.release();
      }

      expect(await identities()).toHaveLength(1);
    });

    it('reverts cleanly: down() drops the table and up() can recreate it', async () => {
      const queryRunner = dataSource.createQueryRunner();
      try {
        await migration.down(queryRunner);
        expect(await queryRunner.hasTable('user_identity')).toBe(false);
        await migration.up(queryRunner);
        expect(await queryRunner.hasTable('user_identity')).toBe(true);
      } finally {
        await queryRunner.release();
      }
    });
  });

  describe('constraints', () => {
    it('refuses a second identity of the same provider for one account', async () => {
      const { id } = await insertUser(dataSource);
      await service.ensurePassword(id);

      await expect(
        dataSource.query('INSERT INTO "user_identity" ("userId", "provider", "providerUserId") VALUES ($1, $2, $3)', [
          id,
          IDENTITY_PROVIDERS.PASSWORD,
          'another',
        ])
      ).rejects.toThrow(/UQ_user_identity_userId_provider/);
    });

    it('refuses the same provider user id on two accounts', async () => {
      const first = await insertUser(dataSource, { email: 'one@example.com' });
      const second = await insertUser(dataSource, { email: 'two@example.com' });
      const insert = (userId: number) =>
        dataSource.query('INSERT INTO "user_identity" ("userId", "provider", "providerUserId") VALUES ($1, $2, $3)', [
          userId,
          'google',
          'sub-123',
        ]);
      await insert(first.id);

      await expect(insert(second.id)).rejects.toThrow(/UQ_user_identity_provider_providerUserId/);
    });
  });

  describe('ensurePassword', () => {
    it('creates the password identity of an account, with its id as provider user id', async () => {
      const { id } = await insertUser(dataSource);

      await service.ensurePassword(id);

      expect(await identities()).toEqual([
        { userId: id, provider: IDENTITY_PROVIDERS.PASSWORD, providerUserId: String(id) },
      ]);
    });

    it('is safe to call twice', async () => {
      const { id } = await insertUser(dataSource);

      await service.ensurePassword(id);
      await service.ensurePassword(id);

      expect(await identities()).toHaveLength(1);
    });
  });
});
