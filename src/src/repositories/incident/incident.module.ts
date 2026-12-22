// libraries
import { Module } from '@nestjs/common';

// services
import { IncidentService } from './incident.service';

// repositories
import { IncidentRepository } from './repositories/incident.repository';

@Module({
  providers: [IncidentService, IncidentRepository],
  exports: [IncidentService],
})
export class IncidentModule {}
