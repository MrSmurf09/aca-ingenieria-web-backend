// libraries
import { Injectable } from '@nestjs/common';

// services
import { UserService } from '../../repositories/user/user.service';
import { RoleService } from '../../repositories/role/role.service';
import { UserPermissionOverrideService } from '../../repositories/user-permission-override/user-permission-override.service';
import { PermissionsCacheService } from '../../common/service/permissions-cache.service';

/**
 * Combines User + Role + UserPermissionOverride (three different `repositories/` modules, which is
 * exactly why this lives in `core/` instead of inside `repositories/permission/`: Role already imports
 * Permission's module, so a resolver living inside `repositories/permission/` that also needed Role would
 * create permission <-> role circular imports. No entity of its own, no table. The result is cached per user
 * in Redis (PermissionsCacheService) and every write that can change it invalidates the entry.
 */
@Injectable()
export class PermissionsResolverService {
  constructor(
    private readonly userService: UserService,
    private readonly roleService: RoleService,
    private readonly userPermissionOverrideService: UserPermissionOverrideService,
    private readonly permissionsCacheService: PermissionsCacheService
  ) {}

  async getEffectivePermissionKeys(userId: number): Promise<Set<string>> {
    const cached = await this.permissionsCacheService.get(userId);
    if (cached) return new Set(cached.keys);

    const user = await this.userService.findById(userId);
    const roleKeys = user?.roleId ? await this.roleService.getPermissionKeysForRole(user.roleId) : [];
    const overrides = await this.userPermissionOverrideService.findKeyEffectsForUser(userId);

    const effective = new Set(roleKeys);
    for (const override of overrides) {
      if (override.effect === 'grant') effective.add(override.key);
      else effective.delete(override.key);
    }
    await this.permissionsCacheService.set(userId, { roleId: user?.roleId ?? null, keys: [...effective] });
    return effective;
  }
}
