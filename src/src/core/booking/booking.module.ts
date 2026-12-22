// libraries
import { Module } from '@nestjs/common';

// controllers
import { CommonAreaController } from './common-area.controller';
import { ReservationController } from './reservation.controller';

// services
import { BookingService } from './booking.service';
import { CommonAreaAdminService } from './common-area-admin.service';

// modules
import { ApartmentModule } from '../../repositories/apartment/apartment.module';
import { ApartmentResidentModule } from '../../repositories/apartment-resident/apartment-resident.module';
import { CommonAreaModule } from '../../repositories/common-area/common-area.module';
import { ReservationModule } from '../../repositories/reservation/reservation.module';

@Module({
  imports: [ApartmentModule, ApartmentResidentModule, CommonAreaModule, ReservationModule],
  controllers: [CommonAreaController, ReservationController],
  providers: [BookingService, CommonAreaAdminService],
})
export class BookingModule {}
