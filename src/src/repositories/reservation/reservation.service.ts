// libraries
import { HttpStatus, Injectable } from '@nestjs/common';

// exceptions
import { AppException } from '../../common/exceptions/app.exception';

// repositories
import { ReservationRepository } from './repositories/reservation.repository';

// entities
import { ReservationEntity, ReservationStatus } from './entities/reservation.entity';

// constant
import * as ERRORS from './constants/reservation.errors.json';

@Injectable()
export class ReservationService {
  constructor(private readonly repository: ReservationRepository) {}

  findPage(
    page: number,
    limit: number,
    filter: { apartmentId?: number; status?: ReservationStatus }
  ): Promise<[ReservationEntity[], number]> {
    return this.repository.findPage({
      where: filter,
      order: { date: 'DESC', startTime: 'ASC', id: 'DESC' },
      page,
      limit,
    });
  }

  countByFilter(filter: { statuses: ReservationStatus[]; date?: string; apartmentId?: number }): Promise<number> {
    return this.repository.countByFilter(filter);
  }

  findUpcoming(from: string, limit: number, apartmentId?: number): Promise<ReservationEntity[]> {
    return this.repository.findUpcoming(from, limit, apartmentId);
  }

  async findOneOrThrow(id: number, apartmentId?: number): Promise<ReservationEntity> {
    const reservation = await this.repository.findById({ id, ...(apartmentId !== undefined && { apartmentId }) });
    if (!reservation) throw new AppException(ERRORS.notFound, HttpStatus.NOT_FOUND);
    return reservation;
  }

  async createIfFree(data: Partial<ReservationEntity>): Promise<ReservationEntity> {
    const created = await this.repository.createIfFree(data);
    if (!created) throw new AppException(ERRORS.overlap, HttpStatus.CONFLICT);
    return created;
  }

  async transition(id: number, from: ReservationStatus[], status: ReservationStatus): Promise<void> {
    if (!(await this.repository.transition(id, from, status))) {
      throw new AppException(ERRORS.wrongStatus, HttpStatus.CONFLICT);
    }
  }

  countUpcoming(commonAreaId: number, fromDate: string): Promise<number> {
    return this.repository.countUpcoming(commonAreaId, fromDate);
  }

  async remove(id: number): Promise<void> {
    await this.repository.softDelete({ id });
  }
}
