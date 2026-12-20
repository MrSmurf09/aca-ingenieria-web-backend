// libraries
import { Injectable } from '@nestjs/common';

// repositories
import { SystemConstantRepository } from './repositories/system-constant.repository';

// entities
import { SystemConstantEntity } from './entities/system-constant.entity';

@Injectable()
export class SystemConstantService {
  constructor(private readonly systemConstantRepository: SystemConstantRepository) {}

  async findByKey(key: string): Promise<SystemConstantEntity | null> {
    return this.systemConstantRepository.findById({ key });
  }
}
