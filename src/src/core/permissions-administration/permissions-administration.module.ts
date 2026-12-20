// libraries
import { Module } from '@nestjs/common';

// controller
import { PermissionsAdministrationController } from './permissions-administration.controller';

// services
import { PermissionsAdministrationService } from './permissions-administration.service';

// modules
import { UserModule } from '../../repositories/user/user.module';
import { RoleModule } from '../../repositories/role/role.module';
import { WorkspaceModule } from '../../repositories/workspace/workspace.module';
import { PermissionModule } from '../../repositories/permission/permission.module';
import { UserPermissionOverrideModule } from '../../repositories/user-permission-override/user-permission-override.module';

@Module({
  imports: [UserModule, RoleModule, WorkspaceModule, PermissionModule, UserPermissionOverrideModule],
  controllers: [PermissionsAdministrationController],
  providers: [PermissionsAdministrationService],
})
export class PermissionsAdministrationModule {}
