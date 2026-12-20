// Libraries
import { BaseEntity } from '../../../common/entities/base.entity';
import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { Exclude } from 'class-transformer';

// Entities
import { RoleEntity } from '../../role/entities/role.entity';

@Entity('users')
export class UserEntity extends BaseEntity {
  @Column('text')
  name!: string;

  @Column({
    type: 'varchar',
    length: 255,
    unique: true,
  })
  nickName!: string;

  @Column({
    type: 'varchar',
    length: 255,
    unique: true,
  })
  email!: string;

  // Never serialized into any JSON response (see app.module.ts's global
  // ClassSerializerInterceptor) — the password hash cannot leak even if a handler returns this
  // entity directly instead of mapping it to a response DTO.
  @Exclude()
  @Column('text')
  password!: string;

  @Column({
    type: 'boolean',
    default: true,
  })
  isState!: boolean;

  // Temporary lockout after repeated failed logins (see LoginLockoutService).
  @Column({ type: 'int', default: 0 })
  failedLoginAttempts!: number;

  @Column({ type: 'int', default: 0 })
  lockoutCount!: number;

  @Column({ type: 'timestamp', nullable: true })
  lockedUntil!: Date | null;

  // Nullable: a brand-new user has no role until an administrator assigns one (see the
  // user-roles-permissions spec, Flow 2/6).
  @Column({ type: 'int', nullable: true })
  roleId?: number | null;

  @ManyToOne(() => RoleEntity)
  @JoinColumn({ name: 'roleId' })
  role?: RoleEntity;

  // True for an account an administrator created with a temporary password: the server refuses every route but the
  // change-password ones until the user replaces it (see PasswordChangeRequiredInterceptor).
  @Column({ type: 'boolean', default: false })
  mustChangePassword!: boolean;

  // The profile photo: a row of `file` (foreign key in the migration, no relation here so `user` never imports `file`).
  @Column({ type: 'int', nullable: true })
  avatarFileId?: number | null;
}
