// libraries
import { HttpStatus, Injectable } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';

// services
import { PermissionsCacheService } from '../../common/service/permissions-cache.service';

// exceptions
import { AppException } from '../../common/exceptions/app.exception';

// repositories
import { WorkspaceRepository } from './repositories/workspace.repository';

// entities
import { WorkspaceEntity } from './entities/workspace.entity';

// dto
import { CreateWorkspaceDto, UpdateWorkspaceDto, WorkspaceTreeDto } from './dto/workspace.controller.dto';

// constant
import * as CONSTANTS_WORKSPACE_ERROR from './constants/workspace.errors.json';

// PostgreSQL error code for unique_violation
const UNIQUE_VIOLATION = '23505';

@Injectable()
export class WorkspaceService {
  constructor(
    private readonly workspaceRepository: WorkspaceRepository,
    private readonly permissionsCacheService: PermissionsCacheService
  ) {}

  async create(createWorkspaceDto: CreateWorkspaceDto): Promise<WorkspaceEntity> {
    await this.assertKeyUnique(createWorkspaceDto.key);
    const { parentId } = createWorkspaceDto;
    if (parentId !== undefined && parentId !== null) await this.assertParentExists(parentId);
    try {
      return await this.workspaceRepository.create(createWorkspaceDto);
    } catch (error: unknown) {
      this.throwIfUniqueViolation(error);
      throw error;
    }
  }

  async findOne(id: number): Promise<WorkspaceEntity> {
    const workspace = await this.workspaceRepository.findById({ id });
    if (!workspace) throw new AppException(CONSTANTS_WORKSPACE_ERROR.notFound, HttpStatus.NOT_FOUND);
    return workspace;
  }

  // For other modules (e.g. `permission`) to validate a workspaceId without importing this
  // module's repository, per the one-way `core -> repositories -> common` dependency rule.
  async exists(id: number): Promise<boolean> {
    return (await this.workspaceRepository.findById({ id })) !== null;
  }

  async update(updateWorkspaceDto: UpdateWorkspaceDto): Promise<boolean> {
    const { id, ...data } = updateWorkspaceDto;
    await this.findOne(id);
    if (data.key) await this.assertKeyUnique(data.key, id);
    // null moves the workspace to the root: there is no parent to check.
    if (data.parentId !== undefined && data.parentId !== null) await this.assertParentExists(data.parentId);
    try {
      await this.workspaceRepository.updateById({ id }, data);
    } catch (error: unknown) {
      this.throwIfUniqueViolation(error);
      throw error;
    }
    // `isActive` or the parent can change which permissions count for anyone.
    await this.permissionsCacheService.invalidateAll();
    return true;
  }

  // Every workspace, inactive ones included (catalog administration), in menu order.
  async findAll(): Promise<WorkspaceEntity[]> {
    return await this.workspaceRepository
      .find()
      .orderBy('"group"', 'ASC')
      .addOrderBy('"sortOrder"', 'ASC')
      .addOrderBy('id', 'ASC')
      .getMany();
  }

  // Soft delete only: `permission` rows (and child workspaces) reference `workspace`. Refused while it has
  // active children: getTree() would otherwise lift them to the root of the menu.
  async remove(id: number): Promise<boolean> {
    await this.findOne(id);
    const activeChildren = await this.workspaceRepository.findAll({ parentId: id, isActive: true });
    if (activeChildren.length > 0) {
      throw new AppException(CONSTANTS_WORKSPACE_ERROR.hasActiveChildren, HttpStatus.CONFLICT);
    }
    await this.workspaceRepository.updateById({ id }, { isActive: false });
    await this.permissionsCacheService.invalidateAll();
    return true;
  }

  // Small catalog table: loads every active row once and assembles the parentId adjacency list
  // into a nested tree in memory instead of a recursive SQL CTE.
  async getTree(): Promise<WorkspaceTreeDto[]> {
    const rows = await this.workspaceRepository.findAll({ isActive: true });
    const byId = new Map<number, WorkspaceTreeDto>(rows.map((row) => [row.id, { ...row, children: [] }]));
    const roots: WorkspaceTreeDto[] = [];

    for (const row of rows) {
      const node = byId.get(row.id);
      if (!node) continue;
      const parent = row.parentId ? byId.get(row.parentId) : undefined;
      if (parent) parent.children.push(node);
      else roots.push(node);
    }

    // sortOrder is optional on the DTO (input side defaults to 0 at the DB level) but always present
    // on a row actually read back from the table; the `?? 0` only satisfies the DTO's wider type.
    const bySortOrder = (a: WorkspaceTreeDto, b: WorkspaceTreeDto) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
    const sortTree = (nodes: WorkspaceTreeDto[]) => {
      nodes.sort(bySortOrder);
      nodes.forEach((node) => sortTree(node.children));
    };
    sortTree(roots);

    return roots;
  }

  private async assertKeyUnique(key: string, excludeId?: number): Promise<void> {
    const builder = this.workspaceRepository.find().where('key = :key', { key });
    if (excludeId !== undefined) builder.andWhere('id != :excludeId', { excludeId });
    const existing = await builder.getOne();
    if (existing) throw new AppException(CONSTANTS_WORKSPACE_ERROR.keyAlreadyExists, HttpStatus.CONFLICT);
  }

  private async assertParentExists(parentId: number): Promise<void> {
    const parent = await this.workspaceRepository.findById({ id: parentId });
    if (!parent) throw new AppException(CONSTANTS_WORKSPACE_ERROR.parentNotFound, HttpStatus.BAD_REQUEST);
  }

  private throwIfUniqueViolation(error: unknown): void {
    if (!(error instanceof QueryFailedError)) return;
    const { code } = error.driverError as { code?: string };
    if (code !== UNIQUE_VIOLATION) return;
    throw new AppException(CONSTANTS_WORKSPACE_ERROR.keyAlreadyExists, HttpStatus.CONFLICT);
  }
}
