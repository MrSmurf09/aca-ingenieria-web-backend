// libraries
import { Module } from '@nestjs/common';

// controller
import { UserAdministrationController } from './user-administration.controller';

// services
import { UserAdministrationService } from './user-administration.service';

// modules
import { UserModule } from '../../repositories/user/user.module';
import { RoleModule } from '../../repositories/role/role.module';
import { ApartmentResidentModule } from '../../repositories/apartment-resident/apartment-resident.module';
import { RefreshTokenModule } from '../../repositories/refresh-token/refresh-token.module';
import { AccountActivationModule } from '../account-activation/account-activation.module';

@Module({
  imports: [UserModule, RoleModule, RefreshTokenModule, ApartmentResidentModule, AccountActivationModule],
  controllers: [UserAdministrationController],
  providers: [UserAdministrationService],
})
export class UserAdministrationModule {}
