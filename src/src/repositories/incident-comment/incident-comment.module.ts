// libraries
import { Module } from '@nestjs/common';

// services
import { IncidentCommentService } from './incident-comment.service';

// repositories
import { IncidentCommentRepository } from './repositories/incident-comment.repository';

@Module({
  providers: [IncidentCommentService, IncidentCommentRepository],
  exports: [IncidentCommentService],
})
export class IncidentCommentModule {}
