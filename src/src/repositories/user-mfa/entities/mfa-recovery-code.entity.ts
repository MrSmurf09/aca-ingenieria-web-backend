// libraries
import { Column, Entity } from 'typeorm';
import { Exclude } from 'class-transformer';

// entities
import { BaseEntity } from '../../../common/entities/base.entity';

// One single-use recovery code of an account. Only the Argon2 hash is stored (plus a keyed lookup value that finds the
// row without trying every hash): the code is shown once, at creation.
@Entity('mfa_recovery_code')
export class MfaRecoveryCodeEntity extends BaseEntity {
  @Column({ type: 'int' })
  userId!: number;

  @Exclude()
  @Column({ type: 'text' })
  codeHash!: string;

  // Hex HMAC of the normalized code (see SecretCipherService.keyedHash): not a verifier, only the way to find the row.
  @Exclude()
  @Column({ type: 'char', length: 64 })
  lookupHash!: string;

  @Column({ type: 'timestamp', nullable: true })
  usedAt!: Date | null;
}
