// libraries
import { Module } from '@nestjs/common';

// controller
import { ResidencyController } from './residency.controller';

// services
import { ResidencyService } from './residency.service';

// modules
import { ApartmentModule } from '../../repositories/apartment/apartment.module';
import { ApartmentResidentModule } from '../../repositories/apartment-resident/apartment-resident.module';
import { UserModule } from '../../repositories/user/user.module';

@Module({
  imports: [ApartmentModule, ApartmentResidentModule, UserModule],
  controllers: [ResidencyController],
  providers: [ResidencyService],
})
export class ResidencyModule {}
