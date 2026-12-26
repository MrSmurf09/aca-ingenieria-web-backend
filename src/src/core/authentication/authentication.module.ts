// libraries
import { Module } from '@nestjs/common';

// controller
import { AuthenticationController } from './authentication.controller';

// services
import { AuthenticationService } from './authentication.service';
import { RecoveryTicketService } from './recovery-ticket.service';
import { JsonWebTokenService } from '../../common/service/json-web-token.service';

// modules
import { UserModule } from '../../repositories/user/user.module';
import { CodeSmsModule } from '../../repositories/code-sms/code-sms.module';
import { RefreshTokenModule } from '../../repositories/refresh-token/refresh-token.module';
import { UserMfaModule } from '../../repositories/user-mfa/user-mfa.module';
import { MfaModule } from '../mfa/mfa.module';

@Module({
  imports: [UserModule, CodeSmsModule, RefreshTokenModule, UserMfaModule, MfaModule],
  controllers: [AuthenticationController],
  providers: [AuthenticationService, JsonWebTokenService, RecoveryTicketService],
})
export class AuthenticationModule {}
