// libraries
import { Injectable, Logger } from '@nestjs/common';

// repositories
import { LogRepository } from './repositories/log.repository';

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
}
