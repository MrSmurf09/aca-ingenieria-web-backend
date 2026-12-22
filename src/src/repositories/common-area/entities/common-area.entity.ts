// libraries
import { Column, Entity } from 'typeorm';

// entities
import { BaseEntity } from '../../../common/entities/base.entity';

@Entity('common_area')
export class CommonAreaEntity extends BaseEntity {
  @Column({ type: 'varchar', length: 80 })
  name!: string;

  @Column({ type: 'varchar', length: 300, default: '' })
  description!: string;

  @Column({ type: 'int' })
  capacity!: number;

  @Column({ type: 'time' })
  openTime!: string;

  @Column({ type: 'time' })
  closeTime!: string;

  @Column({ type: 'boolean', default: true })
  requiresApproval!: boolean;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;
}
