// libraries
import { createParamDecorator, ExecutionContext } from '@nestjs/common';

// strategies
import { AuthenticatedUser } from '../strategies/jwt.strategy.service';

/** The authenticated user set by the JWT strategy. Use it instead of ids sent by the client. */
export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext): AuthenticatedUser => {
  return context.switchToHttp().getRequest<{ user: AuthenticatedUser }>().user;
});
