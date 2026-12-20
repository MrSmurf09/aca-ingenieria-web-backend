// Libraries
import { Column, Entity } from 'typeorm';

// Entities
import { BaseEntity } from '../../../common/entities/base.entity';

@Entity('action')
export class ActionEntity extends BaseEntity {
  @Column({ type: 'varchar', length: 40, nullable: false, unique: true })
  key!: string;

  @Column({ type: 'varchar', length: 80, nullable: false })
  label!: string;

  @Column({ type: 'boolean', nullable: false, default: true })
  isActive!: boolean;
}
