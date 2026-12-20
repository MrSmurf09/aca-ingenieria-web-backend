// Libraries
import { Column, Entity, Index } from 'typeorm';

// Entities
import { BaseEntity } from '../../../common/entities/base.entity';

@Entity('log')
export class LogEntity extends BaseEntity {
  @Column('varchar', { length: 255 })
  action!: string;

  @Column('varchar', { length: 10 })
  method!: string;

  @Column('varchar', { length: 500, nullable: true })
  url!: string | null;

  @Column('text', { nullable: true })
  params!: string | null;

  @Column('text', { nullable: true })
  query!: string | null;

  @Column('text', { nullable: true })
  body!: string | null;

  @Column('text', { nullable: true })
  description!: string | null;

  @Column('varchar', { length: 10 })
  status!: string;

  @Column('int', { nullable: true })
  statusCode!: number | null;

  @Column('int', { nullable: true })
  userId!: number | null;

  // Masked email of the actor on public routes (login) where there is no authenticated user.
  @Column('varchar', { length: 255, nullable: true })
  actor!: string | null;

  @Column('varchar', { length: 150, nullable: true })
  module!: string | null;

  @Index()
  @Column('varchar', { length: 100, nullable: true })
  requestId!: string | null;

  @Column('int', { nullable: true })
  durationMs!: number | null;
}
