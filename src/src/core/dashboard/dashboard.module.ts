// libraries
import { Module } from '@nestjs/common';

// controller
import { DashboardController } from './dashboard.controller';

// services
import { DashboardService } from './dashboard.service';

// modules
import { ApartmentModule } from '../../repositories/apartment/apartment.module';
import { ApartmentResidentModule } from '../../repositories/apartment-resident/apartment-resident.module';
import { CommonAreaModule } from '../../repositories/common-area/common-area.module';
import { IncidentModule } from '../../repositories/incident/incident.module';
import { ReservationModule } from '../../repositories/reservation/reservation.module';
import { VisitModule } from '../../repositories/visit/visit.module';

@Module({
  imports: [ApartmentModule, ApartmentResidentModule, CommonAreaModule, IncidentModule, ReservationModule, VisitModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
