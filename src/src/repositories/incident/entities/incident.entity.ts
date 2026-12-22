// libraries
import { Column, Entity } from 'typeorm';

// entities
import { BaseEntity } from '../../../common/entities/base.entity';

export const INCIDENT_STATUSES = ['open', 'in_progress', 'resolved', 'closed'] as const;
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];

export const INCIDENT_PRIORITIES = ['low', 'medium', 'high'] as const;
export type IncidentPriority = (typeof INCIDENT_PRIORITIES)[number];

@Entity('incident')
export class IncidentEntity extends BaseEntity {
  @Column({ type: 'int', nullable: true })
  apartmentId!: number | null;

  @Column({ type: 'int' })
  reportedById!: number;

  @Column({ type: 'varchar', length: 120 })
  title!: string;

  @Column({ type: 'varchar', length: 2000 })
  description!: string;

  @Column({ type: 'varchar', length: 10, default: 'medium' })
  priority!: IncidentPriority;

  @Column({ type: 'varchar', length: 12, default: 'open' })
  status!: IncidentStatus;
}
