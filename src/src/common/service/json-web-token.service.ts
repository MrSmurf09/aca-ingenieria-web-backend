// Libraries
import { Injectable, InternalServerErrorException, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

// Constants
import * as messageError from '../constants/services/json-web-token.json';
import { AuthMethod } from '../constants/services/auth-token.constants';

export interface JwtPayload {
  id: number;
  amr?: AuthMethod;
  iat?: number;
}

// Algorithm, lifetime and maxAge are set once in the JwtModule (CommonModule), so sign and verify cannot diverge.
@Injectable()
export class JsonWebTokenService {
  private readonly logger = new Logger('JsonWebTokenService');
  constructor(private readonly jwtService: JwtService) {}

  getJwtToken(payload: JwtPayload, method: AuthMethod = 'pwd') {
    try {
      return this.jwtService.sign({ id: payload.id, amr: method });
    } catch (error) {
      this.logger.error(error);
      throw new InternalServerErrorException(messageError.getJwtToken);
    }
  }

  verifyToken(token: string) {
    try {
      return this.jwtService.verify<JwtPayload>(token);
    } catch (error) {
      this.logger.warn(error instanceof Error ? error.message : 'Invalid token');
      throw new UnauthorizedException(messageError.verifyToken);
    }
  }
}
