// libraries
import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth } from '@nestjs/swagger';

// guards
import { PermissionsGuard } from './permissions.guard';

export const PERMISSION_METADATA_KEY = 'permission';

export interface PermissionMetadata {
  workspaceKey: string;
  actionKey: string;
}

// Chains JWT authentication + permission authorization + the Swagger bearer-auth marker in one
// decorator, mirroring se-21's @CheckPermission. Place on a handler (or a whole controller) instead
// of the bare @UseGuards(AuthGuard('jwt')) it replaces.
export const RequirePermission = (workspaceKey: string, actionKey: string): MethodDecorator & ClassDecorator =>
  applyDecorators(
    SetMetadata(PERMISSION_METADATA_KEY, { workspaceKey, actionKey } satisfies PermissionMetadata),
    UseGuards(AuthGuard('jwt'), PermissionsGuard),
    ApiBearerAuth('access-token')
  );
