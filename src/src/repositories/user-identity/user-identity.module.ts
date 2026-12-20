// libraries
import { Module } from '@nestjs/common';

// services
import { UserIdentityService } from './user-identity.service';

// repositories
import { UserIdentityRepository } from './repositories/user-identity.repository';

@Module({
  providers: [UserIdentityService, UserIdentityRepository],
  exports: [UserIdentityService],
})
export class UserIdentityModule {}
