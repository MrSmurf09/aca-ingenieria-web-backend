// libraries
import { Injectable, Logger } from '@nestjs/common';

// repositories
import { LogFilters, LogRepository } from './repositories/log.repository';

// entities
import { LogEntity } from './entities/log.entity';

// dto
import { LogEntityDto } from './dto/log.dto';

@Injectable()
export class LogService {
  private readonly logger = new Logger(LogService.name);

  constructor(private readonly logRepository: LogRepository) {}

  // Never throws: a failed audit write must not break the business response, but it must not be silent either.
  async createLog(dto: LogEntityDto): Promise<void> {
    try {
      await this.logRepository.create(dto);
    } catch (error: unknown) {
      this.logger.error(
        `Could not persist audit log "${dto.action}" (requestId ${dto.requestId ?? 'n/a'}): ${
          error instanceof Error ? error.message : String(error)
        }`
      );
    }
  }

  findPage(filters: LogFilters, page: number, limit: number, order: 'ASC' | 'DESC'): Promise<[LogEntity[], number]> {
    return this.logRepository.findFiltered(filters, page, limit, order);
  }

  findOneById(id: number): Promise<LogEntity | null> {
    return this.logRepository.findOneById(id);
  }

  findByRequestId(requestId: string): Promise<LogEntity[]> {
    return this.logRepository.findByRequestId(requestId);
  }

  distinctModules(): Promise<string[]> {
    return this.logRepository.distinctModules();
  }
}
