// libraries
import { HttpStatus, Injectable } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';

// services
import { PermissionsCacheService } from '../../common/service/permissions-cache.service';

// exceptions
import { AppException } from '../../common/exceptions/app.exception';

// repositories
import { ActionRepository } from './repositories/action.repository';

// entities
import { ActionEntity } from './entities/action.entity';

// dto
import { CreateActionDto, FindAllActionDto, UpdateActionDto } from './dto/action.controller.dto';

// constant
import * as CONSTANTS_ACTION_ERROR from './constants/action.errors.json';

// PostgreSQL error code for unique_violation
const UNIQUE_VIOLATION = '23505';

@Injectable()
export class ActionService {
  constructor(
    private readonly actionRepository: ActionRepository,
    private readonly permissionsCacheService: PermissionsCacheService
  ) {}

  async create(createActionDto: CreateActionDto): Promise<ActionEntity> {
    await this.assertKeyUnique(createActionDto.key);
    try {
      return await this.actionRepository.create(createActionDto);
    } catch (error: unknown) {
      this.throwIfUniqueViolation(error);
      throw error;
    }
  }

  async findAll(findAllActionDto: FindAllActionDto): Promise<ActionEntity[]> {
    return await this.actionRepository.findAll(findAllActionDto);
  }

  // For other modules (e.g. `permission`) to validate an actionId without importing this
  // module's repository, per the one-way `core -> repositories -> common` dependency rule.
  async exists(id: number): Promise<boolean> {
    return (await this.actionRepository.findById({ id })) !== null;
  }

  async findOne(id: number): Promise<ActionEntity> {
    const action = await this.actionRepository.findById({ id });
    if (!action) throw new AppException(CONSTANTS_ACTION_ERROR.notFound, HttpStatus.NOT_FOUND);
    return action;
  }

  async update(updateActionDto: UpdateActionDto): Promise<boolean> {
    const { id, ...data } = updateActionDto;
    await this.findOne(id);
    if (data.key) await this.assertKeyUnique(data.key, id);
    try {
      await this.actionRepository.updateById({ id }, data);
    } catch (error: unknown) {
      this.throwIfUniqueViolation(error);
      throw error;
    }
    await this.permissionsCacheService.invalidateAll();
    return true;
  }

  // Soft delete only: `action` rows are FK-referenced by `permission`.
  async remove(id: number): Promise<boolean> {
    await this.findOne(id);
    await this.actionRepository.updateById({ id }, { isActive: false });
    await this.permissionsCacheService.invalidateAll();
    return true;
  }

  private async assertKeyUnique(key: string, excludeId?: number): Promise<void> {
    const builder = this.actionRepository.find().where('key = :key', { key });
    if (excludeId !== undefined) builder.andWhere('id != :excludeId', { excludeId });
    const existing = await builder.getOne();
    if (existing) throw new AppException(CONSTANTS_ACTION_ERROR.keyAlreadyExists, HttpStatus.CONFLICT);
  }

  private throwIfUniqueViolation(error: unknown): void {
    if (!(error instanceof QueryFailedError)) return;
    const { code } = error.driverError as { code?: string };
    if (code !== UNIQUE_VIOLATION) return;
    throw new AppException(CONSTANTS_ACTION_ERROR.keyAlreadyExists, HttpStatus.CONFLICT);
  }
}
