// libraries
import { Module } from '@nestjs/common';

// services
import { VisitService } from './visit.service';

// repositories
import { VisitRepository } from './repositories/visit.repository';

@Module({
  providers: [VisitService, VisitRepository],
  exports: [VisitService],
})
export class VisitModule {}
