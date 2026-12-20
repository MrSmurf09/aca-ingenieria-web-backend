// Libraries
import { Column, Entity, Index } from 'typeorm';

// Entities
import { BaseEntity } from '../../../common/entities/base.entity';

@Entity('log_error')
export class LogsErrorEntity extends BaseEntity {
  @Column('varchar', { length: 20 })
  level!: string;

  @Column('text')
  message!: string;

  @Column('text', { nullable: true })
  stack!: string | null;

  @Column('varchar', { length: 255, nullable: true })
  context!: string | null;

  @Index()
  @Column('varchar', { length: 100, nullable: true })
  requestId!: string | null;

  @Column('int', { nullable: true })
  userId!: number | null;

  @Column('varchar', { length: 500, nullable: true })
  url!: string | null;

  @Column('varchar', { length: 10, nullable: true })
  method!: string | null;

  @Column('int', { nullable: true })
  statusCode!: number | null;

  @Column('varchar', { length: 100, nullable: true })
  errorCode!: string | null;

  @Column('text', { nullable: true })
  request!: string | null;

  @Column('text', { nullable: true })
  additionalInfo!: string | null;
}
