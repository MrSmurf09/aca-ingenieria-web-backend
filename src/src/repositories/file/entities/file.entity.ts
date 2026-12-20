// Libraries
import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';

// Constants
import { FilePurpose } from '../../../common/constants/global/file-purposes.constants';

// Entities
import { UserEntity } from '../../user/entities/user.entity';
import { BaseEntity } from '../../../common/entities/base.entity';

@Entity('file')
@Index('IDX_file_purpose_ownerId', ['purpose', 'ownerId'])
export class FileEntity extends BaseEntity {
  @Column({ type: 'int' })
  ownerId!: number;

  @ManyToOne(() => UserEntity)
  @JoinColumn({ name: 'ownerId' })
  owner?: UserEntity;

  // What the file is for (`file-purposes.json`), set by the code that stores it, never by the client. The column is the
  // source of truth; the key prefix of new objects is informational and nothing parses it.
  @Column({ type: 'varchar', length: 32 })
  purpose!: FilePurpose;

  // Display only: the client's name, sanitized. The object is stored under `storageKey`, never under this name.
  @Column({ type: 'varchar', length: 255 })
  originalName!: string;

  // The type detected from the file's first bytes, not the one the client declared.
  @Column({ type: 'varchar', length: 100 })
  mime!: string;

  @Column({ type: 'int' })
  size!: number;

  @Column({ type: 'varchar', length: 255, unique: true })
  storageKey!: string;

  // Which FileStorage driver holds the object (`local` or `s3`), so a file survives a driver change.
  @Column({ type: 'varchar', length: 20 })
  driver!: string;

  @Column({ type: 'varchar', length: 64 })
  checksum!: string;
}
