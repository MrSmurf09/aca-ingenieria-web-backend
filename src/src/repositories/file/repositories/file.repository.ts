// libraries
import { Injectable } from '@nestjs/common';
import { DataSource, LessThan } from 'typeorm';

// repositories
import { BaseRepository } from '../../../common/repositories/base.repository';
import { FileEntity } from '../entities/file.entity';

// dto
import { FileEntityDto } from '../dto/file.entity.dto';

@Injectable()
export class FileRepository extends BaseRepository<FileEntity, FileEntityDto> {
  constructor(dataSource: DataSource) {
    super(FileEntity, dataSource);
  }

  // Files soft-deleted before `cutoff`, for the nightly job that removes their object and their row.
  async findDeletedBefore(cutoff: Date): Promise<FileEntity[]> {
    return await this.repository.find({ where: { deletedAt: LessThan(cutoff) }, withDeleted: true });
  }
}
