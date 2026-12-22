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

  // Apartments that nobody lives in yet.
  async countWithoutResidents(): Promise<number> {
    const rows = await this.dataSource.query<{ total: string }[]>(
      `SELECT COUNT(*) AS "total" FROM "apartment" a
       WHERE a."deletedAt" IS NULL
         AND NOT EXISTS (
           SELECT 1 FROM "apartment_resident" r WHERE r."apartmentId" = a."id" AND r."deletedAt" IS NULL
         )`
    );
    return Number(rows[0]?.total ?? 0);
  }

  countAll(): Promise<number> {
    return this.repository.count();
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
