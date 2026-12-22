// libraries
import { Injectable } from '@nestjs/common';
import { DataSource, FindOptionsWhere, ILike, In, Not, QueryDeepPartialEntity } from 'typeorm';

// repositories
import { BaseRepository } from '../../../common/repositories/base.repository';

// entities
import { IncidentEntity, IncidentPriority, IncidentStatus } from '../entities/incident.entity';

export interface IncidentFilter {
  reportedById?: number;
  status?: IncidentStatus;
  priority?: IncidentPriority;
  search?: string;
}

@Injectable()
export class IncidentRepository extends BaseRepository<IncidentEntity, Partial<IncidentEntity>> {
  constructor(dataSource: DataSource) {
    super(IncidentEntity, dataSource);
  }

  findPageByFilter(page: number, limit: number, filter: IncidentFilter): Promise<[IncidentEntity[], number]> {
    const base: FindOptionsWhere<IncidentEntity> = {
      ...(filter.reportedById !== undefined && { reportedById: filter.reportedById }),
      ...(filter.status && { status: filter.status }),
      ...(filter.priority && { priority: filter.priority }),
    };
    // `%`, `_` and `\` are literal characters in a search box, not pattern wildcards.
    const term = filter.search?.trim().replace(/[\\%_]/g, '\\$&');
    const where = term
      ? [
          { ...base, title: ILike(`%${term}%`) },
          { ...base, description: ILike(`%${term}%`) },
        ]
      : base;
    return this.findPage({ where, order: { id: 'DESC' }, page, limit });
  }

  countByFilter(filter: { status: IncidentStatus; reportedById?: number }): Promise<number> {
    return this.repository.countBy(filter);
  }

  // The latest incidents that are not closed yet, newest first.
  findRecentOpen(limit: number, reportedById?: number): Promise<IncidentEntity[]> {
    return this.repository.find({
      where: { status: Not('closed'), ...(reportedById !== undefined && { reportedById }) },
      order: { id: 'DESC' },
      take: limit,
    });
  }

  // Changes the row only while it is still in `from`; answers whether it did.
  async transition(id: number, from: IncidentStatus, data: QueryDeepPartialEntity<IncidentEntity>): Promise<boolean> {
    const result = await this.repository.update({ id, status: from }, data);
    return result.affected === 1;
  }

  // One statement: the status is checked in the same query that deletes.
  async removeWhenIn(id: number, statuses: IncidentStatus[]): Promise<boolean> {
    const result = await this.repository.softDelete({ id, status: In(statuses) });
    return result.affected === 1;
  }
}
