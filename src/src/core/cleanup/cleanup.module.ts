// libraries
import { Module } from '@nestjs/common';

// modules
import { CodeSmsModule } from '../../repositories/code-sms/code-sms.module';
import { RefreshTokenModule } from '../../repositories/refresh-token/refresh-token.module';
import { FileModule } from '../../repositories/file/file.module';

// cleanup
import { CleanupTasks } from './cleanup.tasks';

@Module({
  imports: [RefreshTokenModule, CodeSmsModule, FileModule],
  providers: [CleanupTasks],
})
export class CleanupModule {}
