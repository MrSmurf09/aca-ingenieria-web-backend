// libraries
import { Module } from '@nestjs/common';

// services
import { MaintenanceService } from './maintenance.service';

// modules
import { SystemConstantModule } from '../../repositories/system-constant/system-constant.module';

@Module({
  imports: [SystemConstantModule],
  providers: [MaintenanceService],
  exports: [MaintenanceService],
})
export class MaintenanceModule {}
