// libraries
import { Global, Module } from '@nestjs/common';

// controller
import { PermissionsResolverController } from './permissions-resolver.controller';

// services
import { PermissionsResolverService } from './permissions-resolver.service';

// guards
import { PermissionsGuard } from './permissions.guard';

// modules
import { UserModule } from '../../repositories/user/user.module';
import { RoleModule } from '../../repositories/role/role.module';
import { UserPermissionOverrideModule } from '../../repositories/user-permission-override/user-permission-override.module';

// Global so `PermissionsGuard` (used via `@RequirePermission(...)` on any controller) resolves its
// constructor dependencies without every feature module importing this one explicitly — the same
// reason ThrottlerGuard/AuditInterceptor are registered once instead of per-module.
@Global()
@Module({
  imports: [UserModule, RoleModule, UserPermissionOverrideModule],
  controllers: [PermissionsResolverController],
  providers: [PermissionsResolverService, PermissionsGuard],
  exports: [PermissionsResolverService, PermissionsGuard],
})
export class PermissionsResolverModule {}
