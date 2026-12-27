// libraries
import { Injectable } from '@nestjs/common';
import { DataSource, SelectQueryBuilder } from 'typeorm';

// utils
import { toUtcTimestamp } from '../../../common/utils/utc-timestamp';

// repositories
import { BaseRepository } from '../../../common/repositories/base.repository';
import { LogEntity } from '../entities/log.entity';

// dto
import { LogEntityDto } from '../dto/log.dto';

export interface LogFilters {
  module?: string;
  action?: string;
  method?: string;
  status?: string;
  userId?: number;
  search?: string;
  from?: Date;
  to?: Date;
}

// The entries of one request: a correlation id comes from a header, so what it can pull in is capped.
const RELATED_LIMIT = 100;

// `%`, `_` and `\` are literal characters in a search box, not pattern wildcards.
const escapeLike = (term: string): string => term.trim().replace(/[\\%_]/g, '\\$&');

@Injectable()
export class LogRepository extends BaseRepository<LogEntity, LogEntityDto> {
  constructor(dataSource: DataSource) {
    super(LogEntity, dataSource);
  }

  // Newest first by default. `to` is exclusive (the start of the day after the last day asked for).
  async findFiltered(
    filters: LogFilters,
    page: number,
    limit: number,
    order: 'ASC' | 'DESC'
  ): Promise<[LogEntity[], number]> {
    const query = this.applyFilters(this.repository.createQueryBuilder('log'), filters)
      .orderBy('log.createdAt', order)
      .addOrderBy('log.id', order)
      .skip((page - 1) * limit)
      .take(limit);
    return query.getManyAndCount();
  }

  findOneById(id: number): Promise<LogEntity | null> {
    return this.repository.findOne({ where: { id } });
  }

  findByRequestId(requestId: string): Promise<LogEntity[]> {
    return this.repository.find({ where: { requestId }, order: { createdAt: 'ASC', id: 'ASC' }, take: RELATED_LIMIT });
  }

  async distinctModules(): Promise<string[]> {
    const rows = await this.repository
      .createQueryBuilder('log')
      .select('DISTINCT log.module', 'module')
      .where('log.module IS NOT NULL')
      .orderBy('log.module', 'ASC')
      .getRawMany<{ module: string }>();
    return rows.map((row) => row.module);
  }

  private applyFilters(query: SelectQueryBuilder<LogEntity>, filters: LogFilters): SelectQueryBuilder<LogEntity> {
    if (filters.module) query.andWhere('log.module = :module', { module: filters.module });
    if (filters.action)
      query.andWhere('LOWER(log.action) LIKE LOWER(:action)', { action: `%${escapeLike(filters.action)}%` });
    if (filters.method) query.andWhere('log.method = :method', { method: filters.method });
    if (filters.status) query.andWhere('log.status = :status', { status: filters.status });
    if (filters.userId !== undefined) query.andWhere('log.userId = :userId', { userId: filters.userId });
    if (filters.from)
      query.andWhere('log.createdAt >= CAST(:from AS timestamp)', { from: toUtcTimestamp(filters.from) });
    if (filters.to) query.andWhere('log.createdAt < CAST(:to AS timestamp)', { to: toUtcTimestamp(filters.to) });
    if (filters.search) {
      query.andWhere(
        '(LOWER(log.url) LIKE LOWER(:term) OR LOWER(log.actor) LIKE LOWER(:term) OR LOWER(log.requestId) LIKE LOWER(:term) OR LOWER(log.description) LIKE LOWER(:term))',
        { term: `%${escapeLike(filters.search)}%` }
      );
    }
    return query;
  }
}
