// libraries
import { CallHandler, ExecutionContext, HttpStatus, Injectable, NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { Observable } from 'rxjs';

// constants
import * as CONSTANTS_GLOBAL_ERROR from '../constants/global/error.json';

// decorators
import { ALLOW_PENDING_PASSWORD_CHANGE_KEY } from '../decorators/allow-pending-password-change.decorator';

// exceptions
import { AppException } from '../exceptions/app.exception';

/**
 * An account an administrator created has a temporary password and must replace it before doing anything else. This is
 * the server's rule (a redirect in the UI alone would be skipped by calling the API). It is an interceptor, not a
 * guard, because global guards run before `AuthGuard('jwt')` and cannot see the user yet; interceptors run after every
 * guard and before the handler. Public routes have no user and are never touched.
 */
@Injectable()
export class PasswordChangeRequiredInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();

    const { user } = context.switchToHttp().getRequest<Request & { user?: { mustChangePassword?: boolean } }>();
    if (user?.mustChangePassword !== true) return next.handle();

    const allowed = this.reflector.get<boolean | undefined>(ALLOW_PENDING_PASSWORD_CHANGE_KEY, context.getHandler());
    if (allowed) return next.handle();

    throw new AppException(CONSTANTS_GLOBAL_ERROR.passwordChangeRequired, HttpStatus.FORBIDDEN);
  }
}
