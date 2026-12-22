// libraries
import { Injectable } from '@nestjs/common';
import { DataSource, In, LessThan, MoreThan, MoreThanOrEqual } from 'typeorm';

// repositories
import { BaseRepository } from '../../../common/repositories/base.repository';

// entities
import { ACTIVE_STATUSES, ReservationEntity, ReservationStatus } from '../entities/reservation.entity';

// Namespace of the advisory lock, so it cannot clash with another feature's lock on the same number.
const LOCK_NAMESPACE = 4101;

@Injectable()
export class ReservationRepository extends BaseRepository<ReservationEntity, Partial<ReservationEntity>> {
  constructor(dataSource: DataSource) {
    super(ReservationEntity, dataSource);
  }

  // Inserts only if the slot is free. The lock makes two requests for one area run one after the other; it ends with
  // the transaction. Answers null when the slot is taken.
  createIfFree(data: Partial<ReservationEntity>): Promise<ReservationEntity | null> {
    return this.dataSource.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock($1, $2)', [LOCK_NAMESPACE, data.commonAreaId]);
      const repository = manager.getRepository(ReservationEntity);
      const clash = await repository.findOne({
        where: {
          commonAreaId: data.commonAreaId,
          date: data.date,
          status: In(ACTIVE_STATUSES),
          startTime: LessThan(data.endTime!),
          endTime: MoreThan(data.startTime!),
        },
      });
      return clash ? null : repository.save(repository.create(data));
    });
  }

  countUpcoming(commonAreaId: number, fromDate: string): Promise<number> {
    return this.repository.countBy({ commonAreaId, status: In(ACTIVE_STATUSES), date: MoreThanOrEqual(fromDate) });
  }

  async transition(id: number, from: ReservationStatus[], status: ReservationStatus): Promise<boolean> {
    const result = await this.repository.update({ id, status: In(from) }, { status });
    return result.affected === 1;
  }
}
