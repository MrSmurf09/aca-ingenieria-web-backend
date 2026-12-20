// libraries
import { Module } from '@nestjs/common';

// controller
import { UserController } from './user.controller';

// services
import { UserService } from './user.service';
import { LoginLockoutService } from './services/login-lockout.service';

// repositories
import { UserRepository } from './repositories/user.repository';

// modules
import { UserIdentityModule } from '../user-identity/user-identity.module';

@Module({
  imports: [UserIdentityModule],
  controllers: [UserController],
  providers: [UserService, UserRepository, LoginLockoutService],
  exports: [UserService],
})
export class UserModule {}
