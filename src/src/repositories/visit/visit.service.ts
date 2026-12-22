// libraries
import { HttpStatus, Injectable } from '@nestjs/common';

// exceptions
import { AppException } from '../../common/exceptions/app.exception';

// repositories
import { VisitFilter, VisitRepository } from './repositories/visit.repository';

// entities
import { VisitEntity, VisitStatus } from './entities/visit.entity';

// constant
import * as ERRORS from './constants/visit.errors.json';

@Injectable()
export class VisitService {
  constructor(private readonly visitRepository: VisitRepository) {}

  findPage(page: number, limit: number, filter: VisitFilter): Promise<[VisitEntity[], number]> {
    return this.visitRepository.findPageByFilter(page, limit, filter);
  }

  // `apartmentId` narrows the lookup: a visit of another apartment does not exist for the caller.
  async findOneOrThrow(id: number, apartmentId?: number): Promise<VisitEntity> {
    const visit = await this.visitRepository.findById({ id, ...(apartmentId !== undefined && { apartmentId }) });
    if (!visit) throw new AppException(ERRORS.notFound, HttpStatus.NOT_FOUND);
    return visit;
  }

  countByFilter(filter: { status: VisitStatus; visitDate?: string; apartmentId?: number }): Promise<number> {
    return this.visitRepository.countByFilter(filter);
  }

  findUpcoming(from: string, limit: number, apartmentId?: number): Promise<VisitEntity[]> {
    return this.visitRepository.findUpcoming(from, limit, apartmentId);
  }

  create(data: Partial<VisitEntity>): Promise<VisitEntity> {
    return this.visitRepository.create(data);
  }

  async transition(id: number, from: VisitStatus, data: Partial<VisitEntity>): Promise<void> {
    if (!(await this.visitRepository.transition(id, from, data))) {
      throw new AppException(ERRORS.wrongStatus, HttpStatus.CONFLICT);
    }
  }

  async remove(id: number, allowedStatuses: VisitStatus[]): Promise<void> {
    if (!(await this.visitRepository.removeWhenIn(id, allowedStatuses))) {
      throw new AppException(ERRORS.wrongStatus, HttpStatus.CONFLICT);
    }
  }
}
