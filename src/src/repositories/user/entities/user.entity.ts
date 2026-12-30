// Libraries
import { BaseEntity } from '../../../common/entities/base.entity';
import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { Exclude } from 'class-transformer';

// Entities
import { RoleEntity } from '../../role/entities/role.entity';

// Unique only among the accounts that are not deleted (migration UniqueOnlyAmongActiveUsers): a deleted user frees its
// email and nickname. The index names keep "email" and "nickName": UserService maps the violation to a 409 by name.
@Index('users_email_active_key', ['email'], { unique: true, where: '"deletedAt" IS NULL' })
@Index('users_nickName_active_key', ['nickName'], { unique: true, where: '"deletedAt" IS NULL' })
@Entity('users')
export class UserEntity extends BaseEntity {
  @Column('text')
  name!: string;

  @Column({
    type: 'varchar',
    length: 255,
  })
  nickName!: string;

  @Column({
    type: 'varchar',
    length: 255,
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
