// libraries
import { Module } from '@nestjs/common';

// controller
import { MfaController } from './mfa.controller';

// services
import { MfaChallengeService } from './mfa-challenge.service';
import { MfaFlowService } from './mfa-flow.service';

// guards
import { MfaEnabledGuard } from './mfa-enabled.guard';

// modules
import { UserModule } from '../../repositories/user/user.module';
import { UserMfaModule } from '../../repositories/user-mfa/user-mfa.module';
import { RefreshTokenModule } from '../../repositories/refresh-token/refresh-token.module';

@Module({
  imports: [UserModule, UserMfaModule, RefreshTokenModule],
  controllers: [MfaController],
  providers: [MfaChallengeService, MfaFlowService, MfaEnabledGuard],
  exports: [MfaChallengeService],
})
export class MfaModule {}
