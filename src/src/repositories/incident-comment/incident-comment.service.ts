// libraries
import { Injectable } from '@nestjs/common';

// repositories
import { IncidentCommentRepository } from './repositories/incident-comment.repository';

// entities
import { IncidentCommentEntity } from './entities/incident-comment.entity';

@Injectable()
export class IncidentCommentService {
  constructor(private readonly incidentCommentRepository: IncidentCommentRepository) {}

  findByIncident(incidentId: number): Promise<IncidentCommentEntity[]> {
    return this.incidentCommentRepository.findByIncident(incidentId);
  }

  create(incidentId: number, authorId: number, body: string): Promise<IncidentCommentEntity> {
    return this.incidentCommentRepository.create({ incidentId, authorId, body });
  }
}
