// libraries
import { Module } from '@nestjs/common';

// services
import { UserPermissionOverrideService } from './user-permission-override.service';

// repositories
import { UserPermissionOverrideRepository } from './repositories/user-permission-override.repository';

// modules
import { PermissionModule } from '../permission/permission.module';

@Module({
  imports: [PermissionModule],
  providers: [UserPermissionOverrideService, UserPermissionOverrideRepository],
  exports: [UserPermissionOverrideService],
})
export class UserPermissionOverrideModule {}
