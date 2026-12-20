// libraries
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';

// testing
import { createTestApp, insertUser, resetDatabase } from '../../testing/create-test-app';

// constants
import { CLEANUP_LOCK_KEY } from '../../common/constants/global/cleanup.constants';
import * as FILE_PURPOSE from '../../common/constants/global/file-purposes.json';

// services
import { RefreshTokenService } from '../../repositories/refresh-token/refresh-token.service';
import { FileService } from '../../repositories/file/file.service';

// cleanup
import { CleanupTasks } from './cleanup.tasks';

describe('CleanupTasks (integration)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let tasks: CleanupTasks;
  let userId: number;

  const insertToken = (hash: string, expiresAt: string, revokedAt: string | null = null) =>
    dataSource.query(
      `INSERT INTO "refresh_token" ("userId", "tokenHash", "familyId", "expiresAt", "revokedAt")
       VALUES ($1, $2, gen_random_uuid(), now() + $3::interval, ${revokedAt ? 'now() + $4::interval' : 'NULL'})`,
      revokedAt ? [userId, hash, expiresAt, revokedAt] : [userId, hash, expiresAt]
    );

  const insertCode = (code: string, expiresAt: string) =>
    dataSource.query(`INSERT INTO "code_sms" ("userId", "code", "expiresAt") VALUES ($1, $2, now() + $3::interval)`, [
      userId,
      code,
      expiresAt,
    ]);

  const remaining = async (table: string, column: string): Promise<string[]> =>
    (await dataSource.query<Record<string, string>[]>(`SELECT "${column}" FROM "${table}" ORDER BY "${column}"`)).map(
      (row) => row[column]
    );

  beforeAll(async () => {
    ({ app, dataSource } = await createTestApp());
    tasks = app.get(CleanupTasks);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
    ({ id: userId } = await insertUser(dataSource));
  });

  it('deletes refresh tokens expired or revoked more than 7 days ago and keeps the rest (AC10)', async () => {
    await insertToken('expired-long-ago', '-10 days');
    await insertToken('revoked-long-ago', '+20 days', '-8 days');
    await insertToken('expired-yesterday', '-1 day');
    await insertToken('revoked-yesterday', '+20 days', '-1 day');
    await insertToken('active', '+20 days');

    await expect(tasks.run()).resolves.toBe('done');

    expect(await remaining('refresh_token', 'tokenHash')).toEqual(['active', 'expired-yesterday', 'revoked-yesterday']);
  });

  it('deletes verification codes expired more than 1 day ago and keeps the rest (AC11)', async () => {
    await insertCode('old', '-2 days');
    await insertCode('just-expired', '-1 hour');
    await insertCode('valid', '+10 minutes');

    await tasks.run();

    expect(await remaining('code_sms', 'code')).toEqual(['just-expired', 'valid']);
  });

  it('skips the run when another replica holds the lock, and runs again once it is released (AC12)', async () => {
    await insertCode('old', '-2 days');
    const otherReplica = dataSource.createQueryRunner();
    await otherReplica.connect();
    await otherReplica.query('SELECT pg_advisory_lock($1)', [CLEANUP_LOCK_KEY]);

    try {
      await expect(tasks.run()).resolves.toBe('skipped');
      expect(await remaining('code_sms', 'code')).toEqual(['old']);
    } finally {
      await otherReplica.query('SELECT pg_advisory_unlock($1)', [CLEANUP_LOCK_KEY]);
      await otherReplica.release();
    }

    await expect(tasks.run()).resolves.toBe('done');
    expect(await remaining('code_sms', 'code')).toEqual([]);
  });

  it('logs a failing run without throwing and releases the lock (AC13)', async () => {
    const failing = vi
      .spyOn(app.get(RefreshTokenService), 'purgeExpired')
      .mockRejectedValueOnce(new Error('database exploded'));
    const logged = vi.spyOn(tasks['logger'], 'error').mockImplementation(() => undefined);

    await expect(tasks.run()).resolves.toBe('failed');

    expect(failing).toHaveBeenCalledTimes(1);
    expect(logged).toHaveBeenCalled();
    await expect(tasks.run()).resolves.toBe('done');
  });

  describe('files', () => {
    const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);
    let files: FileService;

    const storeDeleted = async (deletedAgo: string) => {
      const file = await files.store({
        ownerId: userId,
        buffer: PNG,
        originalName: 'a.png',
        purpose: FILE_PURPOSE.GENERAL,
      });
      await files.softDelete(file.id);
      await dataSource.query(`UPDATE "file" SET "deletedAt" = now() - $1::interval WHERE "id" = $2`, [
        deletedAgo,
        file.id,
      ]);
      return file;
    };

    const objectExists = async (storageKey: string): Promise<boolean> => {
      try {
        const stream = await files.openContent({ storageKey } as never);
        stream.destroy();
        return true;
      } catch {
        return false;
      }
    };

    beforeAll(() => {
      files = app.get(FileService, { strict: false });
    });

    it('removes the object and the row of files deleted more than 30 days ago and keeps the rest (AC6)', async () => {
      const old = await storeDeleted('31 days');
      const recent = await storeDeleted('2 days');
      const live = await files.store({
        ownerId: userId,
        buffer: PNG,
        originalName: 'b.png',
        purpose: FILE_PURPOSE.GENERAL,
      });

      await expect(tasks.run()).resolves.toBe('done');

      expect((await remaining('file', 'id')).map(Number)).toEqual([recent.id, live.id].sort((a, b) => a - b));
      expect(await objectExists(old.storageKey)).toBe(false);
      expect(await objectExists(recent.storageKey)).toBe(true);
      expect(await objectExists(live.storageKey)).toBe(true);
    });

    it('purges prefixed and legacy keys alike, by the storageKey of the row (AC10)', async () => {
      const avatar = await files.store({
        ownerId: userId,
        buffer: PNG,
        originalName: 'a.png',
        purpose: FILE_PURPOSE.AVATAR,
      });
      expect(avatar.storageKey.startsWith('avatar/')).toBe(true);
      // A file stored before purposes existed: legacy `<yyyy>/<mm>/<uuid>.<ext>` key, written straight to the storage.
      const legacyKey = '2026/01/00000000-0000-4000-8000-000000000001.png';
      await files['storage'].put(legacyKey, PNG, 'image/png');
      const [legacy] = await dataSource.query<{ id: number }[]>(
        `INSERT INTO "file" ("ownerId", "purpose", "originalName", "mime", "size", "storageKey", "driver", "checksum")
         VALUES ($1, 'general', 'old.png', 'image/png', $2, $3, 's3', $4) RETURNING "id"`,
        [userId, PNG.length, legacyKey, 'a'.repeat(64)]
      );
      for (const id of [avatar.id, legacy.id]) {
        await files.softDelete(id);
        await dataSource.query(`UPDATE "file" SET "deletedAt" = now() - interval '31 days' WHERE "id" = $1`, [id]);
      }

      await expect(tasks.run()).resolves.toBe('done');

      expect(await remaining('file', 'id')).toEqual([]);
      expect(await objectExists(avatar.storageKey)).toBe(false);
      expect(await objectExists(legacyKey)).toBe(false);
    });

    it('keeps the row when its object cannot be deleted, so the next night retries', async () => {
      const old = await storeDeleted('31 days');
      vi.spyOn(files['storage'], 'delete').mockRejectedValueOnce(new Error('storage unavailable'));
      vi.spyOn(files['logger'], 'error').mockImplementation(() => undefined);

      await tasks.run();
      expect((await remaining('file', 'id')).map(Number)).toEqual([old.id]);

      await tasks.run();
      expect(await remaining('file', 'id')).toEqual([]);
    });
  });
});
