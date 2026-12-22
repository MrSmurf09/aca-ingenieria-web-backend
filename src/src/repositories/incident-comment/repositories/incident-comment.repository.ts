// libraries
import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

// repositories
import { BaseRepository } from '../../../common/repositories/base.repository';

// entities
import { IncidentCommentEntity } from '../entities/incident-comment.entity';

@Injectable()
export class IncidentCommentRepository extends BaseRepository<IncidentCommentEntity, Partial<IncidentCommentEntity>> {
  constructor(dataSource: DataSource) {
    super(IncidentCommentEntity, dataSource);
  }

  // Oldest first, so the conversation reads in order.
  findByIncident(incidentId: number): Promise<IncidentCommentEntity[]> {
    return this.repository.find({ where: { incidentId }, order: { id: 'ASC' } });
  }
}
