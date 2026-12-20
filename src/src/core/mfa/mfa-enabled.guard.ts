// libraries
import { CanActivate, Injectable, NotFoundException } from '@nestjs/common';

// services
import { EnvironmentService } from '../../common/service/environment.service';

// constants
import { MFA_ENABLED_ENV } from '../../common/constants/global/mfa.constants';

// With MFA_ENABLED off the /mfa routes answer 404 (not 403, and before any token is looked at), so a disabled feature
// does not reveal itself. Read on every request: the switch is an environment value, not a cached one.
@Injectable()
export class MfaEnabledGuard implements CanActivate {
  constructor(private readonly environmentService: EnvironmentService) {}

  canActivate(): boolean {
    if (!this.environmentService.getBoolean(MFA_ENABLED_ENV, false)) throw new NotFoundException();
    return true;
  }
}
