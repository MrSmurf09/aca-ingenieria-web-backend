// libraries
import { Column, Entity } from 'typeorm';

// entities
import { BaseEntity } from '../../../common/entities/base.entity';

export const RESIDENT_RELATIONS = ['owner', 'tenant'] as const;
export type ResidentRelation = (typeof RESIDENT_RELATIONS)[number];

// A user lives in one apartment at most (unique userId). Removing the link deletes the row.
@Entity('apartment_resident')
export class ApartmentResidentEntity extends BaseEntity {
  @Column({ type: 'int' })
  apartmentId!: number;

  @Column({ type: 'int', unique: true })
  userId!: number;

  @Column({ type: 'varchar', length: 10 })
  relation!: ResidentRelation;
}
