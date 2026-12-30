// libraries
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import { Injectable } from '@nestjs/common';
import { DataSource, FindOptionsWhere, ILike, In, QueryRunner } from 'typeorm';

// repositories
import { BaseRepository } from '../../../common/repositories/base.repository';
import { UserEntity } from '../entities/user.entity';

// dto
import { UserEntityDto } from '../dto/user.entity.dto';
import { ListUsersQueryDto } from '../dto/user.controller.dto';

// LIKE treats `%`, `_` and `\` as special; escaped, the client's term is matched literally.
const escapeLike = (term: string) => term.replace(/[\\%_]/g, (character) => `\\${character}`);

@Injectable()
export class UserRepository extends BaseRepository<UserEntity, UserEntityDto> {
  constructor(dataSource: DataSource) {
    super(UserEntity, dataSource);
  }

  // The state check is part of the write: of an activation and a temporary password that race, only one finds the account
  // still pending. True when a row changed.
  async updateIfPending(id: number, data: QueryDeepPartialEntity<UserEntity>): Promise<boolean> {
    const result = await this.repository
      .createQueryBuilder()
      .update(UserEntity)
      .set(data)
      .where('id = :id AND "mustChangePassword" = true AND "deletedAt" IS NULL', { id })
      .execute();
    return (result.affected ?? 0) > 0;
  }

  // Only id and name (never the password), also for deleted users: an old record still shows who wrote it.
  async findNamesByIds(ids: number[]): Promise<{ id: number; name: string }[]> {
    if (ids.length === 0) return [];
    return await this.repository.find({ where: { id: In(ids) }, select: { id: true, name: true }, withDeleted: true });
  }

  async findByIdWithRole(id: number): Promise<UserEntity | null> {
    return await this.repository.findOne({ where: { id }, relations: { role: true } });
  }

  // The ids of the active (enabled, not deleted) users that have a role, locked until the transaction ends: two
  // concurrent deletes of the last administrators queue here instead of both reading "there is another one".
  async lockActiveIdsByRoleKey(roleKey: string, queryRunner: QueryRunner): Promise<number[]> {
    const rows = (await queryRunner.query(
      `SELECT u."id" FROM "users" u INNER JOIN "role" r ON r."id" = u."roleId"
       WHERE r."key" = $1 AND u."isState" = true AND u."deletedAt" IS NULL
       ORDER BY u."id" FOR UPDATE OF u`,
      [roleKey]
    )) as { id: number }[];
    return rows.map((row) => row.id);
  }

  // Admin users list (GET /user/list-users): one page, with the role, filtered by text and role keys. The search
  // is an OR over three columns, so each column becomes its own `where` branch carrying the same role filter.
  async findPageWithRole(query: ListUsersQueryDto): Promise<[UserEntity[], number]> {
    const roleFilter: FindOptionsWhere<UserEntity> = query.roleKeys?.length
      ? { role: { key: In(query.roleKeys) } }
      : {};
    const term = query.search?.trim();
    const where = term
      ? (['name', 'nickName', 'email'] as const).map((column) => ({
          ...roleFilter,
          [column]: ILike(`%${escapeLike(term)}%`),
        }))
      : roleFilter;

    return await this.findPage({
      where,
      relations: { role: true },
      order: { [query.sortBy]: query.order, id: 'ASC' },
      page: query.page,
      limit: query.limit,
    });
  }
}
