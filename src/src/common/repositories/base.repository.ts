// libraries
import {
  Repository,
  EntityTarget,
  DataSource,
  ObjectLiteral,
  FindOptionsWhere,
  FindOptionsOrder,
  FindOptionsRelations,
  DeepPartial,
  QueryDeepPartialEntity,
  QueryRunner,
  SelectQueryBuilder,
} from 'typeorm';

export abstract class BaseRepository<T extends ObjectLiteral, C extends DeepPartial<T>> {
  protected readonly repository: Repository<T>;

  constructor(
    protected readonly entity: EntityTarget<T>,
    protected readonly dataSource: DataSource
  ) {
    this.repository = this.dataSource.getRepository(this.entity);
  }

  private getActiveRepository(queryRunner?: QueryRunner): Repository<T> {
    if (queryRunner?.manager) {
      return queryRunner.manager.getRepository<T>(this.entity);
    }
    return this.repository;
  }

  deleteSensitiveData<T extends Record<string, any>>(data: T): Partial<T> {
    if (!data || typeof data !== 'object') return data;

    const sensitiveKeys = [
      'password',
      'isState',
      'createdAt',
      'updatedAt',
      'failedLoginAttempts',
      'lockoutCount',
      'lockedUntil',
    ];
    const cleanedData = { ...data };

    sensitiveKeys.forEach((key) => {
      if (key in cleanedData) {
        delete cleanedData[key];
      }
    });

    return cleanedData;
  }

  find(queryRunner?: QueryRunner): SelectQueryBuilder<T> {
    return this.getActiveRepository(queryRunner).createQueryBuilder();
  }

  // Soft-deleted rows are skipped unless `withDeleted` is true.
  async findById(
    where: FindOptionsWhere<T>[] | FindOptionsWhere<T>,
    queryRunner?: QueryRunner,
    options: { withDeleted?: boolean } = {}
  ): Promise<T | null> {
    return await this.getActiveRepository(queryRunner).findOne({ where, withDeleted: options.withDeleted });
  }

  async findAll(
    where: FindOptionsWhere<T>[] | FindOptionsWhere<T>,
    queryRunner?: QueryRunner,
    options: { withDeleted?: boolean } = {}
  ): Promise<T[]> {
    return await this.getActiveRepository(queryRunner).find({ where, withDeleted: options.withDeleted });
  }

  // One page of the match and its total (count + page in one round trip). `order` should end with a unique column
  // (e.g. `id`) so rows with equal values keep their place across pages.
  async findPage(
    options: {
      where?: FindOptionsWhere<T>[] | FindOptionsWhere<T>;
      order?: FindOptionsOrder<T>;
      relations?: FindOptionsRelations<T>;
      page: number;
      limit: number;
      withDeleted?: boolean;
    },
    queryRunner?: QueryRunner
  ): Promise<[T[], number]> {
    const { where, order, relations, page, limit, withDeleted } = options;
    return await this.getActiveRepository(queryRunner).findAndCount({
      where,
      order,
      relations,
      withDeleted,
      skip: (page - 1) * limit,
      take: limit,
    });
  }

  async create(data: C, queryRunner?: QueryRunner): Promise<T> {
    const repo = this.getActiveRepository(queryRunner);
    const entity = repo.create(data);
    return await repo.save(entity);
  }

  async createList(data: C[], queryRunner?: QueryRunner): Promise<T[]> {
    const repo = this.getActiveRepository(queryRunner);
    const entities = repo.create(data);
    return await repo.save(entities);
  }

  async updateById(
    where: FindOptionsWhere<T>[] | FindOptionsWhere<T>,
    data: QueryDeepPartialEntity<T>,
    queryRunner?: QueryRunner
  ): Promise<void> {
    await this.getActiveRepository(queryRunner).update(where, data);
  }

  async update(
    where: FindOptionsWhere<T>[] | FindOptionsWhere<T>,
    data: QueryDeepPartialEntity<T>,
    queryRunner?: QueryRunner
  ): Promise<void> {
    await this.getActiveRepository(queryRunner).update(where, data);
  }

  // Marks the rows as deleted (find* skip them) instead of removing them; restore() undoes it. For data that
  // expires (tokens, codes) use delete(): nobody needs those back.
  async softDelete(where: FindOptionsWhere<T>[] | FindOptionsWhere<T>, queryRunner?: QueryRunner): Promise<void> {
    await this.getActiveRepository(queryRunner).softDelete(where);
  }

  async restore(where: FindOptionsWhere<T>[] | FindOptionsWhere<T>, queryRunner?: QueryRunner): Promise<void> {
    await this.getActiveRepository(queryRunner).restore(where);
  }

  async deleteById(where: FindOptionsWhere<T>[] | FindOptionsWhere<T>, queryRunner?: QueryRunner): Promise<void> {
    await this.getActiveRepository(queryRunner).delete(where);
  }

  async delete(where: FindOptionsWhere<T>[] | FindOptionsWhere<T>, queryRunner?: QueryRunner): Promise<void> {
    await this.getActiveRepository(queryRunner).delete(where);
  }
}
