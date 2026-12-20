// Libraries
import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';

// Entities
import { BaseEntity } from '../../../common/entities/base.entity';
import { WorkspaceEntity } from '../../workspace/entities/workspace.entity';
import { ActionEntity } from '../../action/entities/action.entity';

@Entity('permission')
export class PermissionEntity extends BaseEntity {
  @Column({ type: 'int', nullable: false })
  workspaceId!: number;

  @ManyToOne(() => WorkspaceEntity)
  @JoinColumn({ name: 'workspaceId' })
  workspace?: WorkspaceEntity;

  @Column({ type: 'int', nullable: false })
  actionId!: number;

  @ManyToOne(() => ActionEntity)
  @JoinColumn({ name: 'actionId' })
  action?: ActionEntity;

  @Column({ type: 'boolean', nullable: false, default: true })
  isActive!: boolean;
}
