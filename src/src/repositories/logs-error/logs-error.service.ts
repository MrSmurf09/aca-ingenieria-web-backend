// libraries
import { Injectable, Logger } from '@nestjs/common';

// repositories
import { LogsErrorRepository } from './repositories/logs-error.repository';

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
}
