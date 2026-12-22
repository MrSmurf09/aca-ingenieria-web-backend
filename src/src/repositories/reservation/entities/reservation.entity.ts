// libraries
import { Column, Entity } from 'typeorm';

// entities
import { BaseEntity } from '../../../common/entities/base.entity';

export const RESERVATION_STATUSES = ['pending', 'approved', 'rejected', 'cancelled'] as const;
export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];

// The statuses that hold the time slot.
export const ACTIVE_STATUSES: ReservationStatus[] = ['pending', 'approved'];

@Entity('reservation')
export class ReservationEntity extends BaseEntity {
  @Column({ type: 'int' })
  commonAreaId!: number;

  @Column({ type: 'int' })
  apartmentId!: number;

  @Column({ type: 'int' })
  createdById!: number;

  @Column({ type: 'date' })
  date!: string;

  @Column({ type: 'time' })
  startTime!: string;

  @Column({ type: 'time' })
  endTime!: string;

  @Column({ type: 'varchar', length: 10 })
  status!: ReservationStatus;
}
