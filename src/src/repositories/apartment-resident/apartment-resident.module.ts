// libraries
import { Module } from '@nestjs/common';

// services
import { ApartmentResidentService } from './apartment-resident.service';

// repositories
import { ApartmentResidentRepository } from './repositories/apartment-resident.repository';

@Module({
  providers: [ApartmentResidentService, ApartmentResidentRepository],
  exports: [ApartmentResidentService],
})
export class ApartmentResidentModule {}
