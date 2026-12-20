// libraries
import { Module } from '@nestjs/common';

// services
import { UserMfaService } from './user-mfa.service';

// repositories
import { UserMfaRepository } from './repositories/user-mfa.repository';
import { MfaRecoveryCodeRepository } from './repositories/mfa-recovery-code.repository';

@Module({
  providers: [UserMfaService, UserMfaRepository, MfaRecoveryCodeRepository],
  exports: [UserMfaService],
})
export class UserMfaModule {}
