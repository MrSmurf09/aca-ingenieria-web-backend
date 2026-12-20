// Libraries
import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';

// Entities
import { BaseEntity } from '../../../common/entities/base.entity';
import { UserEntity } from '../../user/entities/user.entity';
import { PermissionEntity } from '../../permission/entities/permission.entity';

export type UserPermissionOverrideEffect = 'grant' | 'revoke';

@Entity('user_permission_override')
export class UserPermissionOverrideEntity extends BaseEntity {
  @Column({ type: 'int', nullable: false })
  userId!: number;

  @ManyToOne(() => UserEntity)
  @JoinColumn({ name: 'userId' })
  user?: UserEntity;

  @Column({ type: 'int', nullable: false })
  permissionId!: number;

  @ManyToOne(() => PermissionEntity)
  @JoinColumn({ name: 'permissionId' })
  permission?: PermissionEntity;

  // No DB enum type, consistent with the rest of this schema (no enum columns elsewhere).
  @Column({ type: 'varchar', length: 10, nullable: false })
  effect!: UserPermissionOverrideEffect;
}
