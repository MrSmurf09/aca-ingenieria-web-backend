// libraries
import { HttpStatus, Injectable } from '@nestjs/common';
import { In, QueryFailedError } from 'typeorm';

// exceptions
import { AppException } from '../../common/exceptions/app.exception';

// repositories
import { CommonAreaRepository } from './repositories/common-area.repository';

// entities
import { CommonAreaEntity } from './entities/common-area.entity';

// constant
import * as ERRORS from './constants/common-area.errors.json';

const UNIQUE_VIOLATION = '23505';

export type CommonAreaData = Pick<
  CommonAreaEntity,
  'name' | 'description' | 'capacity' | 'openTime' | 'closeTime' | 'requiresApproval' | 'isActive'
>;

@Injectable()
export class CommonAreaService {
  constructor(private readonly repository: CommonAreaRepository) {}

  async findAll(): Promise<CommonAreaEntity[]> {
    const areas = await this.repository.findAll({});
    return areas.sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }

  // Includes deleted areas: an old reservation still needs its name.
  findByIds(ids: number[]): Promise<CommonAreaEntity[]> {
    if (ids.length === 0) return Promise.resolve([]);
    return this.repository.findAll({ id: In(ids) }, undefined, { withDeleted: true });
  }

  async findOneOrThrow(id: number): Promise<CommonAreaEntity> {
    const area = await this.repository.findById({ id });
    if (!area) throw new AppException(ERRORS.notFound, HttpStatus.NOT_FOUND);
    return area;
  }

  create(data: CommonAreaData): Promise<CommonAreaEntity> {
    return this.guardDuplicate(() => this.repository.create(data));
  }

  async update(id: number, data: CommonAreaData): Promise<boolean> {
    await this.findOneOrThrow(id);
    await this.guardDuplicate(() => this.repository.updateById({ id }, data));
    return true;
  }

  async remove(id: number): Promise<void> {
    await this.repository.softDelete({ id });
  }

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
