// libraries
import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

// repositories
import { BaseRepository } from '../../../common/repositories/base.repository';

// entities
import { ApartmentResidentEntity } from '../entities/apartment-resident.entity';

@Injectable()
export class ApartmentResidentRepository extends BaseRepository<
  ApartmentResidentEntity,
  Partial<ApartmentResidentEntity>
> {
  constructor(dataSource: DataSource) {
    super(ApartmentResidentEntity, dataSource);
  }
}
