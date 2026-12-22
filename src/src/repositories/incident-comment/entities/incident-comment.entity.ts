// libraries
import { Column, Entity } from 'typeorm';

// entities
import { BaseEntity } from '../../../common/entities/base.entity';

@Entity('incident_comment')
export class IncidentCommentEntity extends BaseEntity {
  @Column({ type: 'int' })
  incidentId!: number;

  @Column({ type: 'int' })
  authorId!: number;

  @Column({ type: 'varchar', length: 1000 })
  body!: string;
}
