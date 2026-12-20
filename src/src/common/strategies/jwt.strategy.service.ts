// Libraries
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ExtractJwt, Strategy } from 'passport-jwt';
import * as messageError from '../constants/strategies/jwt.json';
import {
  ACCESS_TOKEN_DEFAULT_SECONDS,
  ACCESS_TOKEN_MAX_SECONDS,
  JWT_ALGORITHMS,
  SECRET_KEY_MIN_LENGTH,
  AuthMethod,
} from '../constants/services/auth-token.constants';
import { PassportStrategy } from '@nestjs/passport';

// Service
import { JwtPayload } from '../service/json-web-token.service';
import { EnvironmentService } from '../service/environment.service';

// User
import { UserService } from '../../repositories/user/user.service';
import { UserEntity } from '../../repositories/user/entities/user.entity';

export type { JwtPayload } from '../service/json-web-token.service';

// What `request.user` holds on protected routes: the user plus how and when the session was proven.
export type AuthenticatedUser = UserEntity & { auth: { method?: AuthMethod; issuedAt?: number } };

@Injectable()
export class JwtStrategyService extends PassportStrategy(Strategy) {
  constructor(
    private readonly userService: UserService,
    environmentService: EnvironmentService
  ) {
    super({
      secretOrKey: environmentService.getRequired('SECRET_KEY', SECRET_KEY_MIN_LENGTH),
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      // Fixed algorithm (never `none` or another HS*) and a maximum age, as in the wiki (`algorithms`, `max_age`).
      algorithms: JWT_ALGORITHMS,
      jsonWebTokenOptions: {
        maxAge: environmentService.getInt(
          'JWT_ACCESS_EXPIRES_IN_SECONDS',
          ACCESS_TOKEN_DEFAULT_SECONDS,
          1,
          ACCESS_TOKEN_MAX_SECONDS
        ),
      },
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    const { id } = payload;
    const user = await this.userService.findById(id);

    if (!user) throw new UnauthorizedException(messageError.tokenInvalid);

    if (!user.isState) throw new UnauthorizedException(messageError.userNotAuthorized);

    return Object.assign(user, { auth: { method: payload.amr, issuedAt: payload.iat } });
  }
}
