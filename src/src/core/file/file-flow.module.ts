// libraries
import { Module } from '@nestjs/common';

// controller
import { FileController } from './file.controller';

// services
import { FileAccessService } from './file-access.service';

// modules
import { FileModule } from '../../repositories/file/file.module';

@Module({
  imports: [FileModule],
  controllers: [FileController],
  providers: [FileAccessService],
  exports: [FileAccessService],
})
export class FileFlowModule {}
