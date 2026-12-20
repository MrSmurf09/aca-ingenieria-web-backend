// libraries
import { Module } from '@nestjs/common';

// services
import { CodeSmsService } from './code-sms.service';

// repositories
import { CodeSmsRepository } from './repositories/code-sms.repository';

@Module({
  providers: [CodeSmsService, CodeSmsRepository],
  exports: [CodeSmsService],
})
export class CodeSmsModule {}
