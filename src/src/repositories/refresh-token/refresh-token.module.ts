// libraries
import { Module } from '@nestjs/common';

// services
import { RefreshTokenService } from './refresh-token.service';

// repositories
import { RefreshTokenRepository } from './repositories/refresh-token.repository';

@Module({
  providers: [RefreshTokenService, RefreshTokenRepository],
  exports: [RefreshTokenService],
})
export class RefreshTokenModule {}
