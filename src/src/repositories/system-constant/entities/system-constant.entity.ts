// Libraries
import { Column, Entity } from 'typeorm';

// Entities
import { BaseEntity } from '../../../common/entities/base.entity';

// Key/value switches that operators change directly in the database (e.g. the seeders and maintenance flags).
@Entity('system_constants')
export class SystemConstantEntity extends BaseEntity {
  @Column({ type: 'varchar', length: 255, nullable: false, unique: true })
  key!: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  name?: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  description?: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  value?: string | null;

  @Column({ type: 'boolean', nullable: false, default: true })
  status!: boolean;
}
