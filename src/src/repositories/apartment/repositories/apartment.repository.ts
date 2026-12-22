// libraries
import { Injectable } from '@nestjs/common';
import { DataSource, FindOptionsWhere, ILike } from 'typeorm';

// repositories
import { BaseRepository } from '../../../common/repositories/base.repository';

// entities
import { ApartmentEntity } from '../entities/apartment.entity';

@Injectable()
export class ApartmentRepository extends BaseRepository<ApartmentEntity, Partial<ApartmentEntity>> {
  constructor(dataSource: DataSource) {
    super(ApartmentEntity, dataSource);
  }

  findPageByTerm(page: number, limit: number, search?: string): Promise<[ApartmentEntity[], number]> {
    // `%`, `_` and `\` are literal characters in a search box, not pattern wildcards.
    const term = search?.trim().replace(/[\\%_]/g, '\\$&');
    const where: FindOptionsWhere<ApartmentEntity>[] | undefined = term
      ? [{ tower: ILike(`%${term}%`) }, { number: ILike(`%${term}%`) }]
      : undefined;
    return this.findPage({ where, order: { tower: 'ASC', number: 'ASC', id: 'ASC' }, page, limit });
  }
}
