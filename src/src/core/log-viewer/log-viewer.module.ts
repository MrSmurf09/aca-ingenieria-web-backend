// libraries
import { Module } from '@nestjs/common';

// controller
import { LogViewerController } from './log-viewer.controller';

// services
import { LogViewerService } from './log-viewer.service';

// modules
import { LogModule } from '../../repositories/log/log.module';
import { LogsErrorModule } from '../../repositories/logs-error/logs-error.module';
import { UserModule } from '../../repositories/user/user.module';

@Module({
  imports: [LogModule, LogsErrorModule, UserModule],
  controllers: [LogViewerController],
  providers: [LogViewerService],
})
export class LogViewerModule {}
