// libraries
import { Column, Entity } from 'typeorm';

// entities
import { BaseEntity } from '../../../common/entities/base.entity';

// Only the SHA-256 hash of the token is stored: a database leak does not give usable refresh tokens.
@Entity('refresh_token')
export class RefreshTokenEntity extends BaseEntity {
  @Column({ type: 'int' })
  userId!: number;

  @Column({ type: 'varchar', length: 64, unique: true })
  tokenHash!: string;

  // Every rotation of one login shares the family, so reuse of an old token can revoke the whole chain.
  @Column({ type: 'uuid' })
  familyId!: string;

  @Column({ type: 'timestamp' })
  expiresAt!: Date;

  @Column({ type: 'timestamp', nullable: true })
  revokedAt!: Date | null;

  @Column({ type: 'int', nullable: true })
  replacedBy!: number | null;
}
