// libraries
import { Module } from '@nestjs/common';

// controller
import { AccountActivationController } from './account-activation.controller';

// services
import { AccountActivationService } from './account-activation.service';
import { ActivationTokenService } from './activation-token.service';

// modules
import { UserModule } from '../../repositories/user/user.module';
import { RefreshTokenModule } from '../../repositories/refresh-token/refresh-token.module';

@Module({
  imports: [UserModule, RefreshTokenModule],
  controllers: [AccountActivationController],
  providers: [AccountActivationService, ActivationTokenService],
  exports: [AccountActivationService],
})
export class AccountActivationModule {}
