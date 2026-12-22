// libraries
import { Module } from '@nestjs/common';

// controller
import { IssueTrackingController } from './issue-tracking.controller';

// services
import { IssueTrackingService } from './issue-tracking.service';

// modules
import { ApartmentModule } from '../../repositories/apartment/apartment.module';
import { ApartmentResidentModule } from '../../repositories/apartment-resident/apartment-resident.module';
import { IncidentModule } from '../../repositories/incident/incident.module';
import { IncidentCommentModule } from '../../repositories/incident-comment/incident-comment.module';
import { UserModule } from '../../repositories/user/user.module';

@Module({
  imports: [ApartmentModule, ApartmentResidentModule, IncidentModule, IncidentCommentModule, UserModule],
  controllers: [IssueTrackingController],
  providers: [IssueTrackingService],
})
export class IssueTrackingModule {}
