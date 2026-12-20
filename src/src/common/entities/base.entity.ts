// Libraries
import { CreateDateColumn, DeleteDateColumn, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

export class BaseEntity {
  @PrimaryGeneratedColumn()
  id!: number;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: string;

  @UpdateDateColumn({ type: 'timestamp' })
  updatedAt!: string;

  // Soft delete: set by BaseRepository.softDelete(), which makes find* skip the row until restore(). It means
  // "deleted for everyone"; `isActive`/`isState` keep meaning "disabled" (still listed for admins).
  @DeleteDateColumn({ type: 'timestamp', nullable: true })
  deletedAt!: Date | null;
}
