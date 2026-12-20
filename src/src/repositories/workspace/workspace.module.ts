// libraries
import { Module } from '@nestjs/common';

// controller
import { WorkspaceController } from './workspace.controller';

// services
import { WorkspaceService } from './workspace.service';

// repositories
import { WorkspaceRepository } from './repositories/workspace.repository';

@Module({
  controllers: [WorkspaceController],
  providers: [WorkspaceService, WorkspaceRepository],
  exports: [WorkspaceService],
})
export class WorkspaceModule {}
