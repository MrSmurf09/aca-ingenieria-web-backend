// libraries
import { Injectable, Logger } from '@nestjs/common';

// repositories
import { LogsErrorFilters, LogsErrorRepository } from './repositories/logs-error.repository';

// entities
import { LogsErrorEntity } from './entities/logs-error.entity';

// dto
import { LogsErrorEntityDto } from './dto/logs-error.dto';

@Injectable()
export class LogsErrorService {
  private readonly logger = new Logger(LogsErrorService.name);

  constructor(private readonly logsErrorRepository: LogsErrorRepository) {}

  // Never throws: failing to persist a log must not hide the original error nor break the response.
  async saveError(dto: LogsErrorEntityDto): Promise<void> {
    try {
      await this.logsErrorRepository.create(dto);
    } catch (error: unknown) {
      this.logger.error(`Could not persist log_error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  findPage(
    filters: LogsErrorFilters,
    page: number,
    limit: number,
    order: 'ASC' | 'DESC'
  ): Promise<[LogsErrorEntity[], number]> {
    return this.logsErrorRepository.findFiltered(filters, page, limit, order);
  }

  findOneById(id: number): Promise<LogsErrorEntity | null> {
    return this.logsErrorRepository.findOneById(id);
  }

  findByRequestId(requestId: string): Promise<LogsErrorEntity[]> {
    return this.logsErrorRepository.findByRequestId(requestId);
  }
}
