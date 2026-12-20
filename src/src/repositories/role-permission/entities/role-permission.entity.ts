// Libraries
import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';

// Entities
import { BaseEntity } from '../../../common/entities/base.entity';
import { RoleEntity } from '../../role/entities/role.entity';
import { PermissionEntity } from '../../permission/entities/permission.entity';

@Entity('role_permission')
export class RolePermissionEntity extends BaseEntity {
  @Column({ type: 'int', nullable: false })
  roleId!: number;

  @ManyToOne(() => RoleEntity)
  @JoinColumn({ name: 'roleId' })
  role?: RoleEntity;

  @Column({ type: 'int', nullable: false })
  permissionId!: number;

  @ManyToOne(() => PermissionEntity)
  @JoinColumn({ name: 'permissionId' })
  permission?: PermissionEntity;
}
