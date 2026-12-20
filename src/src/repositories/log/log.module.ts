// libraries
import { Module } from '@nestjs/common';

// services
import { LogService } from './log.service';

// repositories
import { LogRepository } from './repositories/log.repository';

@Module({
  providers: [LogService, LogRepository],
  exports: [LogService],
})
export class LogModule {}
