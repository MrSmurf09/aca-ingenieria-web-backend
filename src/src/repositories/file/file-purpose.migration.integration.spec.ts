// cspell:ignore indexdef regclass (PostgreSQL function names)
// libraries
import { DataSource } from 'typeorm';

// testing
import { createTestDataSource, insertUser, resetDatabase } from '../../testing/create-test-app';

// migrations
import { AddPurposeToFile1793385186746 } from '../../infrastructure/database/migrations/1793385186746-AddPurposeToFile';

const INDEX_NAME = 'IDX_file_purpose_ownerId';

interface PurposeRow {
  id: number;
  purpose: string;
}

describe('AddPurposeToFile migration (integration)', () => {
  let dataSource: DataSource;
  const migration = new AddPurposeToFile1793385186746();

  const insertFile = async (ownerId: number, name: string, withPurpose?: string): Promise<number> => {
    const rows = await dataSource.query<{ id: number }[]>(
      `INSERT INTO "file" ("ownerId", ${withPurpose ? '"purpose", ' : ''}"originalName", "mime", "size", "storageKey", "driver", "checksum")
       VALUES ($1, ${withPurpose ? `'${withPurpose}', ` : ''}$2, 'image/png', 10, $3, 's3', $4) RETURNING "id"`,
      [ownerId, name, `2026/01/${name}`, 'a'.repeat(64)]
    );
    return rows[0].id;
  };

  const purposes = (): Promise<PurposeRow[]> =>
    dataSource.query<PurposeRow[]>('SELECT "id", "purpose" FROM "file" ORDER BY "id"');

  const run = async (direction: 'up' | 'down'): Promise<void> => {
    const queryRunner = dataSource.createQueryRunner();
    try {
      await migration[direction](queryRunner);
    } finally {
      await queryRunner.release();
    }
  };

  beforeAll(async () => {
    dataSource = await createTestDataSource();
  });

  afterAll(async () => {
    // Whatever a test did, the shared test database ends with the column in place.
    await run('up');
    await dataSource.destroy();
  });

  beforeEach(async () => {
    await run('up');
    await resetDatabase(dataSource);
  });

  it('adds a 32-character NOT NULL column with no default and a (purpose, ownerId) index (AC1)', async () => {
    const [column] = await dataSource.query<{ is_nullable: string; column_default: string | null; len: number }[]>(
      `SELECT is_nullable, column_default, character_maximum_length AS len FROM information_schema.columns
       WHERE table_name = 'file' AND column_name = 'purpose'`
    );
    expect(column).toEqual({ is_nullable: 'NO', column_default: null, len: 32 });

    // TypeORM lists index columns in table order, not index order, so the order is read from PostgreSQL itself.
    const [index] = await dataSource.query<{ definition: string }[]>(
      `SELECT pg_get_indexdef($1::text::regclass) AS definition`,
      [`"${INDEX_NAME}"`]
    );
    expect(index.definition).toContain('(purpose, "ownerId")');
  });

  it('refuses a row with no purpose, so a forgotten value fails loudly (AC1)', async () => {
    const { id } = await insertUser(dataSource);

    await expect(
      dataSource.query(
        `INSERT INTO "file" ("ownerId", "originalName", "mime", "size", "storageKey", "driver", "checksum")
         VALUES ($1, 'a.png', 'image/png', 1, 'no-purpose.png', 's3', $2)`,
        [id, 'a'.repeat(64)]
      )
    ).rejects.toThrow(/purpose/);
  });

  it('backfills avatar for the files users point to and general for the rest, soft-deleted ones included (AC2)', async () => {
    const ada = await insertUser(dataSource, { email: 'ada@example.com' });
    await insertUser(dataSource, { email: 'grace@example.com' });
    await run('down');
    const current = await insertFile(ada.id, 'current.png');
    const replaced = await insertFile(ada.id, 'replaced.png');
    const other = await insertFile(ada.id, 'other.png');
    await dataSource.query('UPDATE "file" SET "deletedAt" = now() WHERE "id" = $1', [replaced]);
    await dataSource.query('UPDATE "users" SET "avatarFileId" = $1 WHERE "id" = $2', [current, ada.id]);

    await run('up');

    expect(await purposes()).toEqual([
      { id: current, purpose: 'avatar' },
      { id: replaced, purpose: 'general' },
      { id: other, purpose: 'general' },
    ]);
  });

  it('changes nothing when it runs a second time (AC2)', async () => {
    const ada = await insertUser(dataSource);
    const avatar = await insertFile(ada.id, 'avatar.png', 'avatar');
    await dataSource.query('UPDATE "users" SET "avatarFileId" = $1 WHERE "id" = $2', [avatar, ada.id]);
    const kept = await insertFile(ada.id, 'kept.png', 'general');
    const before = await purposes();

    await run('up');

    expect(await purposes()).toEqual(before);
    expect(before.map((row) => row.id)).toEqual([avatar, kept]);
  });

  it('reverts cleanly: down() drops the column and the index, and up() brings them back (AC1)', async () => {
    await run('down');

    const queryRunner = dataSource.createQueryRunner();
    try {
      const table = await queryRunner.getTable('file');
      expect(table?.findColumnByName('purpose')).toBeUndefined();
      expect(table?.indices.some((candidate) => candidate.name === INDEX_NAME)).toBe(false);

      await run('up');
      expect((await queryRunner.getTable('file'))?.findColumnByName('purpose')).toBeDefined();
    } finally {
      await queryRunner.release();
    }
  });
});
