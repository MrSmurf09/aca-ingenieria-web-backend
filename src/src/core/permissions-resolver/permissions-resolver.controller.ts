// libraries
import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';

// services
import { PermissionsResolverService } from './permissions-resolver.service';

// interface
import { MyPermissionsResponse } from './permissions-resolver.interface';

// swagger
import { API_OPERATION } from './documentation/api-operation';
import { API_ERRORS } from './documentation/api-errors';
import { ApiSwaggerResponse } from '../../infrastructure/documentation/decorators/swagger-decorator';

// decorators
import { CurrentUser } from '../../common/decorators/current-user.decorator';

// strategies
import type { AuthenticatedUser } from '../../common/strategies/jwt.strategy.service';

// constant
import * as CONSTANTS_ENDPOINTS_PERMISSIONS_RESOLVER from './constants/permissions-resolver.endpoints.json';

const CONTROLLER_PATH = CONSTANTS_ENDPOINTS_PERMISSIONS_RESOLVER.CONTROLLER_PATH;

@ApiTags(CONTROLLER_PATH)
@Controller(CONTROLLER_PATH)
export class PermissionsResolverController {
  constructor(private readonly permissionsResolverService: PermissionsResolverService) {}

  // Self-only: any authenticated user needs this to render their own nav menu, not just admins
  // (same reasoning as WorkspaceController.getTree). No @RequirePermission — the caller can only
  // ever see their own effective permissions, never another user's.
  @Get(CONSTANTS_ENDPOINTS_PERMISSIONS_RESOLVER.ME)
  @ApiSwaggerResponse(API_OPERATION.ME, API_ERRORS.ME)
  @ApiOkResponse({ type: MyPermissionsResponse })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('jwt'))
  async me(@CurrentUser() user: AuthenticatedUser): Promise<MyPermissionsResponse> {
    const keys = await this.permissionsResolverService.getEffectivePermissionKeys(user.id);
    return { permissionKeys: Array.from(keys) };
  }
}
