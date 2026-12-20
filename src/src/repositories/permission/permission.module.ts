// libraries
import { Module } from '@nestjs/common';

// controller
import { PermissionController } from './permission.controller';

// services
import { PermissionService } from './permission.service';

// repositories
import { PermissionRepository } from './repositories/permission.repository';

// modules
import { WorkspaceModule } from '../workspace/workspace.module';
import { ActionModule } from '../action/action.module';

@Module({
  imports: [WorkspaceModule, ActionModule],
  controllers: [PermissionController],
  providers: [PermissionService, PermissionRepository],
  exports: [PermissionService],
})
export class PermissionModule {}
