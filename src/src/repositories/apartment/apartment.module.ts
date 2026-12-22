// libraries
import { Module } from '@nestjs/common';

// services
import { ApartmentService } from './apartment.service';

// repositories
import { ApartmentRepository } from './repositories/apartment.repository';

@Module({
  providers: [ApartmentService, ApartmentRepository],
  exports: [ApartmentService],
})
export class ApartmentModule {}
