// libraries
import { DataSource } from 'typeorm';

// testing
import { createTestDataSource, resetDatabase } from '../../testing/create-test-app';

// repositories
import { UserRepository } from '../../repositories/user/repositories/user.repository';

const newUser = (email: string) => ({ name: 'Ada Lovelace', nickName: email, email, password: 'hash' });

describe('BaseRepository (integration)', () => {
  let dataSource: DataSource;
  let repository: UserRepository;

  beforeAll(async () => {
    dataSource = await createTestDataSource();
    repository = new UserRepository(dataSource);
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
  });

  it('creates, finds, updates and deletes a row', async () => {
    const created = await repository.create(newUser('ada@example.com'));
    expect(created.id).toBeGreaterThan(0);

    expect((await repository.findById({ id: created.id }))?.email).toBe('ada@example.com');

    await repository.updateById({ id: created.id }, { name: 'Augusta Ada' });
    expect((await repository.findById({ id: created.id }))?.name).toBe('Augusta Ada');

    await repository.deleteById({ id: created.id });
    expect(await repository.findById({ id: created.id })).toBeNull();
  });

  it('createList stores every row and findAll returns them', async () => {
    await repository.createList([newUser('a@example.com'), newUser('b@example.com')]);

    expect(await repository.findAll({ isState: true })).toHaveLength(2);
  });

  it('keeps the rows of a queryRunner transaction when it commits', async () => {
    const queryRunner = dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    await repository.create(newUser('committed@example.com'), queryRunner);
    await queryRunner.commitTransaction();
    await queryRunner.release();

    expect(await repository.findById({ email: 'committed@example.com' })).not.toBeNull();
  });

  it('discards the rows of a queryRunner transaction when it rolls back', async () => {
    const queryRunner = dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    await repository.create(newUser('rolled-back@example.com'), queryRunner);

    // Inside the transaction the row is visible; outside it is not yet.
    expect(await repository.findById({ email: 'rolled-back@example.com' }, queryRunner)).not.toBeNull();
    expect(await repository.findById({ email: 'rolled-back@example.com' })).toBeNull();

    await queryRunner.rollbackTransaction();
    await queryRunner.release();

    expect(await repository.findById({ email: 'rolled-back@example.com' })).toBeNull();
  });

  it('find() with a queryRunner builds queries inside the same transaction', async () => {
    const queryRunner = dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    await repository.create(newUser('inside@example.com'), queryRunner);

    const inside = await repository.find(queryRunner).where({ email: 'inside@example.com' }).getOne();
    const outside = await repository.find().where({ email: 'inside@example.com' }).getOne();

    await queryRunner.rollbackTransaction();
    await queryRunner.release();
    expect(inside).not.toBeNull();
    expect(outside).toBeNull();
  });

  it('deleteSensitiveData removes the private columns', () => {
    const cleaned = repository.deleteSensitiveData({ id: 1, email: 'a@b.c', password: 'x', lockedUntil: null });

    expect(cleaned).toEqual({ id: 1, email: 'a@b.c' });
  });

  it('findPage returns one page and the total of the whole match', async () => {
    await repository.createList(['c', 'a', 'd', 'b', 'e'].map((letter) => newUser(`${letter}@example.com`)));

    const [items, total] = await repository.findPage({
      where: { isState: true },
      order: { email: 'ASC', id: 'ASC' },
      page: 2,
      limit: 2,
    });

    expect(total).toBe(5);
    expect(items.map((user) => user.email)).toEqual(['c@example.com', 'd@example.com']);
  });

  describe('soft delete', () => {
    it('hides a soft-deleted row from findById, findAll and findPage (AC6)', async () => {
      const kept = await repository.create(newUser('kept@example.com'));
      const gone = await repository.create(newUser('gone@example.com'));

      await repository.softDelete({ id: gone.id });

      expect(await repository.findById({ id: gone.id })).toBeNull();
      expect((await repository.findAll({ isState: true })).map((user) => user.id)).toEqual([kept.id]);
      const [items, total] = await repository.findPage({ where: {}, order: { id: 'ASC' }, page: 1, limit: 10 });
      expect(items.map((user) => user.id)).toEqual([kept.id]);
      expect(total).toBe(1);
    });

    it('keeps the row in the table and shows it again with withDeleted (AC6)', async () => {
      const gone = await repository.create(newUser('gone@example.com'));
      await repository.softDelete({ id: gone.id });

      const [row] = await dataSource.query<{ deletedAt: Date | null }[]>(
        'SELECT "deletedAt" FROM "users" WHERE id = $1',
        [gone.id]
      );
      expect(row.deletedAt).not.toBeNull();
      expect((await repository.findById({ id: gone.id }, undefined, { withDeleted: true }))?.id).toBe(gone.id);
      expect(await repository.findAll({}, undefined, { withDeleted: true })).toHaveLength(1);
      const [items] = await repository.findPage({ where: {}, page: 1, limit: 10, withDeleted: true });
      expect(items).toHaveLength(1);
    });

    it('restore brings the row back (AC6)', async () => {
      const gone = await repository.create(newUser('gone@example.com'));
      await repository.softDelete({ id: gone.id });

      await repository.restore({ id: gone.id });

      expect((await repository.findById({ id: gone.id }))?.id).toBe(gone.id);
    });

    it('frees the unique columns of a deleted row but keeps them unique among active ones (AC8)', async () => {
      const gone = await repository.create(newUser('same@example.com'));
      await repository.softDelete({ id: gone.id });

      const again = await repository.create(newUser('same@example.com'));

      expect(again.id).not.toBe(gone.id);
      await expect(repository.create(newUser('same@example.com'))).rejects.toThrow();
    });
  });
});
