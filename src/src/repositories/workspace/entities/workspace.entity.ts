// Libraries
import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';

// Entities
import { BaseEntity } from '../../../common/entities/base.entity';

@Entity('workspace')
export class WorkspaceEntity extends BaseEntity {
  @Column({ type: 'varchar', length: 80, nullable: false, unique: true })
  key!: string;

  @Column({ type: 'varchar', length: 120, nullable: false })
  label!: string;

  // "" is a valid route for a group-only node that has no page of its own (e.g. a menu section header).
  @Column({ type: 'varchar', length: 160, nullable: true })
  route?: string;

  @Column({ type: 'varchar', length: 80, nullable: true })
  icon?: string;

  @Column({ type: 'int', nullable: false, default: 0 })
  group!: number;

  @Column({ type: 'int', nullable: false, default: 0 })
  sortOrder!: number;

  @Column({ type: 'int', nullable: true })
  parentId?: number;

  @ManyToOne(() => WorkspaceEntity)
  @JoinColumn({ name: 'parentId' })
  parent?: WorkspaceEntity;

  @Column({ type: 'boolean', nullable: false, default: true })
  isActive!: boolean;
}
