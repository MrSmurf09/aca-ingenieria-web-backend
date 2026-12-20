// libraries
import { Module } from '@nestjs/common';

// controller
import { HealthController } from './health.controller';

// services
import { HealthService } from './health.service';

@Module({
  controllers: [HealthController],
  providers: [HealthService],
  exports: [HealthService],
})
export class HealthModule {}
