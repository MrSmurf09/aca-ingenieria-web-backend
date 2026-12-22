// libraries
import { Column, Entity } from 'typeorm';

// entities
import { BaseEntity } from '../../../common/entities/base.entity';

// Unique (tower, number) among live rows only: the partial index lives in the migration.
@Entity('apartment')
export class ApartmentEntity extends BaseEntity {
  @Column({ type: 'varchar', length: 20 })
  tower!: string;

  @Column({ type: 'varchar', length: 10 })
  number!: string;

  @Column({ type: 'int' })
  floor!: number;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;
}
