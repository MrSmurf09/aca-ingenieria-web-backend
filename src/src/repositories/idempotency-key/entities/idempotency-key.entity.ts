// Libraries
import { Column, Entity } from 'typeorm';

// Entities
import { BaseEntity } from '../../../common/entities/base.entity';

export type IdempotencyKeyStatus = 'in_progress' | 'done';

@Entity('idempotency_key')
export class IdempotencyKeyEntity extends BaseEntity {
  @Column({ type: 'uuid' })
  key!: string;

  @Column({ type: 'int' })
  userId!: number;

  @Column({ type: 'varchar', length: 10 })
  method!: string;

  @Column({ type: 'varchar', length: 255 })
  path!: string;

  @Column({ type: 'varchar', length: 64 })
  requestHash!: string;

  @Column({ type: 'varchar', length: 12 })
  status!: IdempotencyKeyStatus;

  @Column({ type: 'int', nullable: true })
  responseStatus!: number | null;

  @Column({ type: 'jsonb', nullable: true })
  responseBody!: unknown;

  @Column({ type: 'timestamp' })
  expiresAt!: Date;
}
