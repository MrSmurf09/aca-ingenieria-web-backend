// libraries
import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';

// services
import { PermissionsResolverService } from './permissions-resolver.service';

// strategies
import { AuthenticatedUser } from '../../common/strategies/jwt.strategy.service';

// decorators
import { PERMISSION_METADATA_KEY, PermissionMetadata } from './require-permission.decorator';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly permissionsResolverService: PermissionsResolverService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const metadata = this.reflector.getAllAndOverride<PermissionMetadata | undefined>(PERMISSION_METADATA_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!metadata) return true;

    const request = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    if (!request.user) throw new UnauthorizedException();

    const effective = await this.permissionsResolverService.getEffectivePermissionKeys(request.user.id);
    return effective.has(`${metadata.workspaceKey}.${metadata.actionKey}`);
  }
}
