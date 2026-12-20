// libraries
import { Module } from '@nestjs/common';

// services
import { SystemConstantService } from './system-constant.service';

// repositories
import { SystemConstantRepository } from './repositories/system-constant.repository';

@Module({
  providers: [SystemConstantService, SystemConstantRepository],
  exports: [SystemConstantService],
})
export class SystemConstantModule {}
