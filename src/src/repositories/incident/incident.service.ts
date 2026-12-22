// libraries
import { HttpStatus, Injectable } from '@nestjs/common';

// exceptions
import { AppException } from '../../common/exceptions/app.exception';

// repositories
import { IncidentFilter, IncidentRepository } from './repositories/incident.repository';

// entities
import { IncidentEntity, IncidentStatus } from './entities/incident.entity';

// constant
import * as ERRORS from './constants/incident.errors.json';

@Injectable()
export class IncidentService {
  constructor(private readonly incidentRepository: IncidentRepository) {}

  findPage(page: number, limit: number, filter: IncidentFilter): Promise<[IncidentEntity[], number]> {
    return this.incidentRepository.findPageByFilter(page, limit, filter);
  }

  countByFilter(filter: { status: IncidentStatus; reportedById?: number }): Promise<number> {
    return this.incidentRepository.countByFilter(filter);
  }

  findRecentOpen(limit: number, reportedById?: number): Promise<IncidentEntity[]> {
    return this.incidentRepository.findRecentOpen(limit, reportedById);
  }

  // `reportedById` narrows the lookup: an incident of someone else does not exist for the caller.
  async findOneOrThrow(id: number, reportedById?: number): Promise<IncidentEntity> {
    const incident = await this.incidentRepository.findById({
      id,
      ...(reportedById !== undefined && { reportedById }),
    });
    if (!incident) throw new AppException(ERRORS.notFound, HttpStatus.NOT_FOUND);
    return incident;
  }

  create(data: Partial<IncidentEntity>): Promise<IncidentEntity> {
    return this.incidentRepository.create(data);
  }

  async transition(id: number, from: IncidentStatus, data: Partial<IncidentEntity>): Promise<void> {
    if (!(await this.incidentRepository.transition(id, from, data))) {
      throw new AppException(ERRORS.wrongStatus, HttpStatus.CONFLICT);
    }
  }

  async remove(id: number, allowedStatuses: IncidentStatus[]): Promise<void> {
    if (!(await this.incidentRepository.removeWhenIn(id, allowedStatuses))) {
      throw new AppException(ERRORS.wrongStatus, HttpStatus.CONFLICT);
    }
  }
}
