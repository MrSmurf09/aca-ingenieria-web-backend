// libraries
import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { timingSafeEqual } from 'crypto';
import { Request } from 'express';

// services
import { MaintenanceService } from './maintenance.service';
import { EnvironmentService } from '../../common/service/environment.service';

// exceptions
import { AppException } from '../../common/exceptions/app.exception';

// constants
import {
  MAINTENANCE_BYPASS_SECRET_KEY,
  MAINTENANCE_BYPASS_SECRET_MIN_LENGTH,
  SKIP_MAINTENANCE_KEY,
} from './constants/maintenance.constants';
import * as CONSTANTS_GLOBAL_HEADERS from '../../common/constants/global/headers.json';
import * as CONSTANTS_ERRORS from './constants/maintenance.errors.json';

// Closes the whole API with a 503 while the maintenance switch is on. It only answers while the process is up: during a
// container restart the proxy answers instead. The team gets through with the bypass header (secret from the environment).
@Injectable()
export class MaintenanceGuard implements CanActivate {
  private readonly bypassSecret: string;

  constructor(
    private readonly reflector: Reflector,
    private readonly maintenanceService: MaintenanceService,
    environmentService: EnvironmentService
  ) {
    // Optional: empty means no bypass. A short secret is a configuration error, so it fails at startup.
    this.bypassSecret = environmentService.get(MAINTENANCE_BYPASS_SECRET_KEY);
    if (this.bypassSecret !== '') {
      environmentService.getRequired(MAINTENANCE_BYPASS_SECRET_KEY, MAINTENANCE_BYPASS_SECRET_MIN_LENGTH);
    }
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const skip = this.reflector.getAllAndOverride<boolean | undefined>(SKIP_MAINTENANCE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skip) return true;

    const state = await this.maintenanceService.getState();
    if (!state.enabled) return true;

    const request = context.switchToHttp().getRequest<Request>();
    if (this.hasBypass(request)) return true;

    // `expected`: a planned closure, not a failure: it is not stored in log_error once per blocked request.
    throw new AppException(CONSTANTS_ERRORS.underMaintenance, HttpStatus.SERVICE_UNAVAILABLE, {
      retryAfterSeconds: state.retryAfterSeconds,
      expected: true,
    });
  }

  private hasBypass(request: Request): boolean {
    if (this.bypassSecret === '') return false;
    const received = request.headers[CONSTANTS_GLOBAL_HEADERS.maintenanceBypass];
    if (typeof received !== 'string') return false;

    const a = Buffer.from(this.bypassSecret);
    const b = Buffer.from(received);
    return a.length === b.length && timingSafeEqual(a, b);
  }
}
