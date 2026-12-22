// libraries
import { Module } from '@nestjs/common';

// services
import { ReservationService } from './reservation.service';

// repositories
import { ReservationRepository } from './repositories/reservation.repository';

@Module({
  providers: [ReservationService, ReservationRepository],
  exports: [ReservationService],
})
export class ReservationModule {}
