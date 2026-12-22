// libraries
import { Module } from '@nestjs/common';

// controller
import { VisitControlController } from './visit-control.controller';

// services
import { VisitControlService } from './visit-control.service';

// modules
import { ApartmentModule } from '../../repositories/apartment/apartment.module';
import { ApartmentResidentModule } from '../../repositories/apartment-resident/apartment-resident.module';
import { VisitModule } from '../../repositories/visit/visit.module';

@Module({
  imports: [ApartmentModule, ApartmentResidentModule, VisitModule],
  controllers: [VisitControlController],
  providers: [VisitControlService],
})
export class VisitControlModule {}
