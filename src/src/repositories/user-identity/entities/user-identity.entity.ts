// libraries
import { Column, Entity, Unique } from 'typeorm';

// entities
import { BaseEntity } from '../../../common/entities/base.entity';

// One way an account can sign in (password, and later Google, Apple...). The foreign key to `users` lives in the
// migration, not as a relation, so this module never imports `user`.
@Entity('user_identity')
@Unique('UQ_user_identity_provider_providerUserId', ['provider', 'providerUserId'])
@Unique('UQ_user_identity_userId_provider', ['userId', 'provider'])
export class UserIdentityEntity extends BaseEntity {
  @Column({ type: 'int' })
  userId!: number;

  // A key of common/constants/global/identity-providers.json.
  @Column({ type: 'varchar', length: 32 })
  provider!: string;

  // The account's id at the provider; for `password` it is the user id as text.
  @Column({ type: 'varchar', length: 255 })
  providerUserId!: string;

  @Column({ type: 'timestamp', nullable: true })
  lastLoginAt!: Date | null;
}
