// libraries
import { DataSource } from 'typeorm';

// testing
import { createTestDataSource, resetDatabase } from '../../../testing/create-test-app';

// repositories
import { FileRepository } from './file.repository';
import { UserRepository } from '../../user/repositories/user.repository';

const newFile = (ownerId: number, overrides: Partial<Record<string, unknown>> = {}) => ({
  ownerId,
  purpose: 'avatar',
  originalName: 'avatar.png',
  mime: 'image/png',
  size: 1024,
  storageKey: `2026/10/${Math.random().toString(36).slice(2)}.png`,
  driver: 'local',
  checksum: 'a'.repeat(64),
  ...overrides,
});

describe('FileRepository (integration)', () => {
  let dataSource: DataSource;
  let repository: FileRepository;
  let ownerId: number;

  beforeAll(async () => {
    dataSource = await createTestDataSource();
    repository = new FileRepository(dataSource);
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
    const owner = await new UserRepository(dataSource).create({
      name: 'Ada Lovelace',
      nickName: 'ada',
      email: 'ada@example.com',
      password: 'hash',
    });
    ownerId = owner.id;
  });

  it('stores the owner and the detected metadata', async () => {
    const created = await repository.create(newFile(ownerId));

    const found = await repository.findById({ id: created.id });
    expect(found).toMatchObject({
      ownerId,
      originalName: 'avatar.png',
      mime: 'image/png',
      size: 1024,
      driver: 'local',
    });
  });

  it('keeps the storage key unique', async () => {
    await repository.create(newFile(ownerId, { storageKey: 'same-key.png' }));

    await expect(repository.create(newFile(ownerId, { storageKey: 'same-key.png' }))).rejects.toThrow();
  });

  it('hides a soft-deleted file from reads until it is restored', async () => {
    const created = await repository.create(newFile(ownerId));

    await repository.softDelete({ id: created.id });
    expect(await repository.findById({ id: created.id })).toBeNull();

    await repository.restore({ id: created.id });
    expect(await repository.findById({ id: created.id })).not.toBeNull();
  });

  it('lists only the files soft-deleted before the cutoff', async () => {
    const old = await repository.create(newFile(ownerId));
    const recent = await repository.create(newFile(ownerId));
    await repository.softDelete({ id: old.id });
    await repository.softDelete({ id: recent.id });
    await dataSource.query(`UPDATE "file" SET "deletedAt" = now() - interval '31 days' WHERE "id" = $1`, [old.id]);

    const expired = await repository.findDeletedBefore(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000));

    expect(expired.map((file) => file.id)).toEqual([old.id]);
  });
});
