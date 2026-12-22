// libraries
import { HttpStatus, Injectable } from '@nestjs/common';
import { In, QueryFailedError } from 'typeorm';

// exceptions
import { AppException } from '../../common/exceptions/app.exception';

// repositories
import { ApartmentRepository } from './repositories/apartment.repository';

// entities
import { ApartmentEntity } from './entities/apartment.entity';

// constant
import * as ERRORS from './constants/apartment.errors.json';

const UNIQUE_VIOLATION = '23505';

export type ApartmentData = Pick<ApartmentEntity, 'tower' | 'number' | 'floor' | 'isActive'>;

@Injectable()
export class ApartmentService {
  constructor(private readonly apartmentRepository: ApartmentRepository) {}

  findPage(page: number, limit: number, search?: string): Promise<[ApartmentEntity[], number]> {
    return this.apartmentRepository.findPageByTerm(page, limit, search);
  }

  countAll(): Promise<number> {
    return this.apartmentRepository.countAll();
  }

  countWithoutResidents(): Promise<number> {
    return this.apartmentRepository.countWithoutResidents();
  }

  findByIds(ids: number[]): Promise<ApartmentEntity[]> {
    if (ids.length === 0) return Promise.resolve([]);
    return this.apartmentRepository.findAll({ id: In(ids) }, undefined, { withDeleted: true });
  }

  async findOneOrThrow(id: number): Promise<ApartmentEntity> {
    const apartment = await this.apartmentRepository.findById({ id });
    if (!apartment) throw new AppException(ERRORS.notFound, HttpStatus.NOT_FOUND);
    return apartment;
  }

  async create(data: ApartmentData): Promise<ApartmentEntity> {
    return this.guardDuplicate(() => this.apartmentRepository.create(data));
  }

  async update(id: number, data: ApartmentData): Promise<boolean> {
    await this.findOneOrThrow(id);
    await this.guardDuplicate(() => this.apartmentRepository.updateById({ id }, data));
    return true;
  }

  async remove(id: number): Promise<void> {
    await this.apartmentRepository.softDelete({ id });
  }

  // The database decides uniqueness, so two simultaneous requests cannot both succeed.
  private async guardDuplicate<T>(write: () => Promise<T>): Promise<T> {
    try {
      return await write();
    } catch (error: unknown) {
      if (error instanceof QueryFailedError && (error.driverError as { code?: string }).code === UNIQUE_VIOLATION) {
        throw new AppException(ERRORS.alreadyExists, HttpStatus.CONFLICT);
      }
      throw error;
    }
  }
}
