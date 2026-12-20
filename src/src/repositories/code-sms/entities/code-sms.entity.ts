// Libraries
import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';

// Entities
import { UserEntity } from '../../user/entities/user.entity';
import { BaseEntity } from '../../../common/entities/base.entity';

@Entity('code_sms')
export class CodeSmsEntity extends BaseEntity {
  @Column('text')
  code!: string;

  @ManyToOne(() => UserEntity)
  @JoinColumn({ name: 'userId' })
  userId!: number;

  @Column({ type: 'timestamp' })
  expiresAt!: Date;

  @Column({ type: 'int', default: 0 })
  attempts!: number;
}
