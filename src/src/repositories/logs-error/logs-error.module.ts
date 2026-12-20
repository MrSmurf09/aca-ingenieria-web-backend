// libraries
import { Module } from '@nestjs/common';

// services
import { LogsErrorService } from './logs-error.service';

// repositories
import { LogsErrorRepository } from './repositories/logs-error.repository';

@Module({
  providers: [LogsErrorService, LogsErrorRepository],
  exports: [LogsErrorService],
})
export class LogsErrorModule {}
