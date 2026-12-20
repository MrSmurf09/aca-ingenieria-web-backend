// libraries
import { Module } from '@nestjs/common';

// controller
import { RoleController } from './role.controller';

// services
import { RoleService } from './role.service';

// repositories
import { RoleRepository } from './repositories/role.repository';
import { RolePermissionRepository } from '../role-permission/repositories/role-permission.repository';

// modules
import { PermissionModule } from '../permission/permission.module';

@Module({
  imports: [PermissionModule],
  controllers: [RoleController],
  providers: [RoleService, RoleRepository, RolePermissionRepository],
  exports: [RoleService],
})
export class RoleModule {}
