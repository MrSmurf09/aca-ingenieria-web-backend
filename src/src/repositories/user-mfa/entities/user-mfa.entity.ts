// libraries
import { Column, Entity } from 'typeorm';
import { Exclude } from 'class-transformer';

// entities
import { BaseEntity } from '../../../common/entities/base.entity';

// The TOTP secret of an account. The foreign key to `users` lives in the migration (no relation here, so this module
// never imports `user`). A row without `confirmedAt` is a setup in progress and does not gate the login.
@Entity('user_mfa')
export class UserMfaEntity extends BaseEntity {
  @Column({ type: 'int', unique: true })
  userId!: number;

  // `v1:<iv>:<tag>:<data>` (AES-256-GCM, see SecretCipherService): never the Base32 secret, never in a response.
  @Exclude()
  @Column({ type: 'text' })
  secretEncrypted!: string;

  @Column({ type: 'timestamp', nullable: true })
  confirmedAt!: Date | null;

  // Step (counter) of the last accepted code: a code of that step or an earlier one is a replay. bigint reads as text.
  @Column({ type: 'bigint', nullable: true })
  lastUsedStep!: string | null;
}
