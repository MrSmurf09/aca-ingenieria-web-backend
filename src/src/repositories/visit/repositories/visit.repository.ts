// libraries
import { Injectable } from '@nestjs/common';
import { DataSource, FindOptionsWhere, ILike, In, MoreThanOrEqual, QueryDeepPartialEntity } from 'typeorm';

// repositories
import { BaseRepository } from '../../../common/repositories/base.repository';

// entities
import { VisitEntity, VisitStatus } from '../entities/visit.entity';

export interface VisitFilter {
  apartmentId?: number;
  status?: VisitStatus;
  date?: string;
  search?: string;
}

@Injectable()
export class VisitRepository extends BaseRepository<VisitEntity, Partial<VisitEntity>> {
  constructor(dataSource: DataSource) {
    super(VisitEntity, dataSource);
  }

  findPageByFilter(page: number, limit: number, filter: VisitFilter): Promise<[VisitEntity[], number]> {
    const base: FindOptionsWhere<VisitEntity> = {
      ...(filter.apartmentId !== undefined && { apartmentId: filter.apartmentId }),
      ...(filter.status && { status: filter.status }),
      ...(filter.date && { visitDate: filter.date }),
    };
    // `%`, `_` and `\` are literal characters in a search box, not pattern wildcards.
    const term = filter.search?.trim().replace(/[\\%_]/g, '\\$&');
    const where = term
      ? (['visitorName', 'visitorDocument', 'vehiclePlate'] as const).map((column) => ({
          ...base,
          [column]: ILike(`%${term}%`),
        }))
      : base;
    return this.findPage({ where, order: { visitDate: 'DESC', id: 'DESC' }, page, limit });
  }

  countByFilter(filter: { status: VisitStatus; visitDate?: string; apartmentId?: number }): Promise<number> {
    return this.repository.countBy(filter);
  }

  // The next announced visits, from `from` on, soonest first.
  findUpcoming(from: string, limit: number, apartmentId?: number): Promise<VisitEntity[]> {
    return this.repository.find({
      where: {
        status: 'expected',
        visitDate: MoreThanOrEqual(from),
        ...(apartmentId !== undefined && { apartmentId }),
      },
      order: { visitDate: 'ASC', id: 'ASC' },
      take: limit,
    });
  }

  // Changes the row only while it is still in `from`; answers whether it did.
  async transition(id: number, from: VisitStatus, data: QueryDeepPartialEntity<VisitEntity>): Promise<boolean> {
    const result = await this.repository.update({ id, status: from }, data);
    return result.affected === 1;
  }

  // One statement: the status is checked in the same query that deletes, so a gate action in between cannot slip past.
  async removeWhenIn(id: number, statuses: VisitStatus[]): Promise<boolean> {
    const result = await this.repository.softDelete({ id, status: In(statuses) });
    return result.affected === 1;
  }
}
