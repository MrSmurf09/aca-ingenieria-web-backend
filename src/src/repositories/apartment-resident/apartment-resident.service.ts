// libraries
import { HttpStatus, Injectable } from '@nestjs/common';
import { In, QueryFailedError } from 'typeorm';

// exceptions
import { AppException } from '../../common/exceptions/app.exception';

// repositories
import { ApartmentResidentRepository } from './repositories/apartment-resident.repository';

// entities
import { ApartmentResidentEntity, ResidentRelation } from './entities/apartment-resident.entity';

// constant
import * as ERRORS from '../apartment/constants/apartment.errors.json';

const UNIQUE_VIOLATION = '23505';

@Injectable()
export class ApartmentResidentService {
  constructor(private readonly repository: ApartmentResidentRepository) {}

  findByApartments(apartmentIds: number[]): Promise<ApartmentResidentEntity[]> {
    if (apartmentIds.length === 0) return Promise.resolve([]);
    return this.repository.findAll({ apartmentId: In(apartmentIds) });
  }

  findByUser(userId: number): Promise<ApartmentResidentEntity | null> {
    return this.repository.findById({ userId });
  }

  async findAssignedUserIds(): Promise<number[]> {
    return (await this.repository.findAll({})).map((resident) => resident.userId);
  }

  async assign(apartmentId: number, userId: number, relation: ResidentRelation): Promise<void> {
    try {
      await this.repository.create({ apartmentId, userId, relation });
    } catch (error: unknown) {
      if (error instanceof QueryFailedError && (error.driverError as { code?: string }).code === UNIQUE_VIOLATION) {
        throw new AppException(ERRORS.alreadyAssigned, HttpStatus.CONFLICT);
      }
      throw error;
    }
  }

  // The person left the system: nothing may keep them in an apartment (the list would try to read a deleted user).
  async unassignAllForUser(userId: number): Promise<void> {
    const link = await this.repository.findById({ userId });
    if (link) await this.repository.delete({ id: link.id });
  }

  async unassign(apartmentId: number, userId: number): Promise<void> {
    const link = await this.repository.findById({ apartmentId, userId });
    if (!link) throw new AppException(ERRORS.notAssigned, HttpStatus.NOT_FOUND);
    await this.repository.delete({ id: link.id });
  }
}
