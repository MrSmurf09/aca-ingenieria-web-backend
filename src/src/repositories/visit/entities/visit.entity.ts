// libraries
import { Column, Entity } from 'typeorm';

// entities
import { BaseEntity } from '../../../common/entities/base.entity';

export const VISIT_STATUSES = ['expected', 'inside', 'left', 'cancelled'] as const;
export type VisitStatus = (typeof VISIT_STATUSES)[number];

@Entity('visit')
export class VisitEntity extends BaseEntity {
  @Column({ type: 'int' })
  apartmentId!: number;

  @Column({ type: 'int' })
  createdById!: number;

  @Column({ type: 'varchar', length: 120 })
  visitorName!: string;

  @Column({ type: 'varchar', length: 30 })
  visitorDocument!: string;

  @Column({ type: 'varchar', length: 10, nullable: true })
  vehiclePlate!: string | null;

  // A calendar day (YYYY-MM-DD), not an instant.
  @Column({ type: 'date' })
  visitDate!: string;

  @Column({ type: 'varchar', length: 10, default: 'expected' })
  status!: VisitStatus;

  @Column({ type: 'timestamptz', nullable: true })
  checkedInAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  checkedOutAt!: Date | null;
}
