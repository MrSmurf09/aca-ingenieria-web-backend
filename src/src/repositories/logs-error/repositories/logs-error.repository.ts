// libraries
import { Injectable } from '@nestjs/common';
import { DataSource, SelectQueryBuilder } from 'typeorm';

// utils
import { toUtcTimestamp } from '../../../common/utils/utc-timestamp';

// repositories
import { BaseRepository } from '../../../common/repositories/base.repository';
import { LogsErrorEntity } from '../entities/logs-error.entity';

// dto
import { LogsErrorEntityDto } from '../dto/logs-error.dto';

export interface LogsErrorFilters {
  level?: string;
  errorCode?: string;
  context?: string;
  search?: string;
  from?: Date;
  to?: Date;
}

// The entries of one request: a correlation id comes from a header, so what it can pull in is capped.
const RELATED_LIMIT = 100;

// `%`, `_` and `\` are literal characters in a search box, not pattern wildcards.
const escapeLike = (term: string): string => term.trim().replace(/[\\%_]/g, '\\$&');

@Injectable()
export class LogsErrorRepository extends BaseRepository<LogsErrorEntity, LogsErrorEntityDto> {
  constructor(dataSource: DataSource) {
    super(LogsErrorEntity, dataSource);
  }

  // Newest first by default. `to` is exclusive (the start of the day after the last day asked for).
  async findFiltered(
    filters: LogsErrorFilters,
    page: number,
    limit: number,
    order: 'ASC' | 'DESC'
  ): Promise<[LogsErrorEntity[], number]> {
    const query = this.applyFilters(this.repository.createQueryBuilder('error'), filters)
      .orderBy('error.createdAt', order)
      .addOrderBy('error.id', order)
      .skip((page - 1) * limit)
      .take(limit);
    return query.getManyAndCount();
  }

  findOneById(id: number): Promise<LogsErrorEntity | null> {
    return this.repository.findOne({ where: { id } });
  }

  findByRequestId(requestId: string): Promise<LogsErrorEntity[]> {
    return this.repository.find({ where: { requestId }, order: { createdAt: 'ASC', id: 'ASC' }, take: RELATED_LIMIT });
  }

  private applyFilters(
    query: SelectQueryBuilder<LogsErrorEntity>,
    filters: LogsErrorFilters
  ): SelectQueryBuilder<LogsErrorEntity> {
    if (filters.level) query.andWhere('error.level = :level', { level: filters.level });
    if (filters.errorCode) query.andWhere('error.errorCode = :errorCode', { errorCode: filters.errorCode });
    if (filters.context)
      query.andWhere('LOWER(error.context) LIKE LOWER(:context)', { context: `%${escapeLike(filters.context)}%` });
    if (filters.from)
      query.andWhere('error.createdAt >= CAST(:from AS timestamp)', { from: toUtcTimestamp(filters.from) });
    if (filters.to) query.andWhere('error.createdAt < CAST(:to AS timestamp)', { to: toUtcTimestamp(filters.to) });
    if (filters.search) {
      query.andWhere(
        '(LOWER(error.message) LIKE LOWER(:term) OR LOWER(error.url) LIKE LOWER(:term) OR LOWER(error.requestId) LIKE LOWER(:term))',
        {
          term: `%${escapeLike(filters.search)}%`,
        }
      );
    }
    return query;
  }
}
