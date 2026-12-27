// libraries
import { HttpStatus, Injectable } from '@nestjs/common';

// exceptions
import { AppException } from '../../common/exceptions/app.exception';

// services
import { LogService } from '../../repositories/log/log.service';
import { LogsErrorService } from '../../repositories/logs-error/logs-error.service';
import { UserService } from '../../repositories/user/user.service';

// entities
import { LogEntity } from '../../repositories/log/entities/log.entity';
import { LogsErrorEntity } from '../../repositories/logs-error/entities/logs-error.entity';

// dto
import { PaginatedResponseDto } from '../../common/dto/pagination.dto';
import {
  ListErrorsQueryDto,
  ListLogsQueryDto,
  LogDetailDto,
  LogErrorDetailDto,
  LogErrorItemDto,
  LogItemDto,
} from './dto/log-viewer.dto';

// utils
import { redactText } from '../../common/utils/redact';
import { safeJson, safeUrl, startOfDay, startOfNextDay } from './lib/log-viewer.util';

// constant
import * as ERRORS from './constants/log-viewer.errors.json';

const dayRange = (query: { from?: string; to?: string }) => ({
  ...(query.from && { from: startOfDay(query.from) }),
  ...(query.to && { to: startOfNextDay(query.to) }),
});

@Injectable()
export class LogViewerService {
  constructor(
    private readonly logService: LogService,
    private readonly logsErrorService: LogsErrorService,
    private readonly userService: UserService
  ) {}

  async listActivity(query: ListLogsQueryDto): Promise<PaginatedResponseDto<LogItemDto>> {
    const [rows, total] = await this.logService.findPage(
      {
        ...dayRange(query),
        ...(query.module && { module: query.module }),
        ...(query.action && { action: query.action }),
        ...(query.method && { method: query.method }),
        ...(query.result && { status: query.result }),
        ...(query.userId !== undefined && { userId: query.userId }),
        ...(query.search && { search: query.search }),
      },
      query.page,
      query.limit,
      query.order
    );
    const names = await this.namesOf(rows.map((row) => row.userId));
    return { items: rows.map((row) => this.toActivity(row, names)), total, page: query.page, limit: query.limit };
  }

  modules(): Promise<string[]> {
    return this.logService.distinctModules();
  }

  async activityDetail(id: number): Promise<LogDetailDto> {
    const row = await this.logService.findOneById(id);
    if (!row) throw new AppException(ERRORS.logNotFound, HttpStatus.NOT_FOUND);
    const errors = row.requestId ? await this.logsErrorService.findByRequestId(row.requestId) : [];
    const names = await this.namesOf([row.userId, ...errors.map((error) => error.userId)]);
    return {
      ...this.toActivity(row, names),
      description: row.description,
      params: safeJson(row.params),
      query: safeJson(row.query),
      body: safeJson(row.body),
      relatedErrors: errors.map((error) => this.toError(error)),
    };
  }

  async listErrors(query: ListErrorsQueryDto): Promise<PaginatedResponseDto<LogErrorItemDto>> {
    const [rows, total] = await this.logsErrorService.findPage(
      {
        ...dayRange(query),
        ...(query.level && { level: query.level }),
        ...(query.errorCode && { errorCode: query.errorCode }),
        ...(query.context && { context: query.context }),
        ...(query.search && { search: query.search }),
      },
      query.page,
      query.limit,
      query.order
    );
    return { items: rows.map((row) => this.toError(row)), total, page: query.page, limit: query.limit };
  }

  async errorDetail(id: number): Promise<LogErrorDetailDto> {
    const row = await this.logsErrorService.findOneById(id);
    if (!row) throw new AppException(ERRORS.logNotFound, HttpStatus.NOT_FOUND);
    const activity = row.requestId ? await this.logService.findByRequestId(row.requestId) : [];
    const names = await this.namesOf(activity.map((entry) => entry.userId));
    return {
      ...this.toError(row),
      stack: row.stack === null ? null : redactText(row.stack),
      request: safeJson(row.request),
      additionalInfo: safeJson(row.additionalInfo),
      relatedActivity: activity.map((entry) => this.toActivity(entry, names)),
    };
  }

  private async namesOf(userIds: (number | null)[]): Promise<Map<number, string>> {
    const ids = userIds.filter((id): id is number => id !== null);
    return ids.length === 0 ? new Map() : this.userService.findNamesByIds(ids);
  }

  private toActivity(row: LogEntity, names: Map<number, string>): LogItemDto {
    return {
      id: row.id,
      createdAt: row.createdAt,
      module: row.module,
      action: row.action,
      method: row.method,
      url: safeUrl(row.url),
      status: row.status,
      statusCode: row.statusCode,
      userId: row.userId,
      userName: row.userId === null ? null : (names.get(row.userId) ?? null),
      actor: row.actor,
      durationMs: row.durationMs,
      requestId: row.requestId,
    };
  }

  private toError(row: LogsErrorEntity): LogErrorItemDto {
    return {
      id: row.id,
      createdAt: row.createdAt,
      level: row.level,
      // Free text can quote the request: masked again on the way out, whatever was stored.
      message: redactText(row.message),
      errorCode: row.errorCode,
      context: row.context,
      method: row.method,
      url: safeUrl(row.url),
      statusCode: row.statusCode,
      userId: row.userId,
      requestId: row.requestId,
    };
  }
}
