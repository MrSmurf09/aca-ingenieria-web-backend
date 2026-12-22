// libraries
import { Module } from '@nestjs/common';

// services
import { CommonAreaService } from './common-area.service';

// repositories
import { CommonAreaRepository } from './repositories/common-area.repository';

@Module({
  providers: [CommonAreaService, CommonAreaRepository],
  exports: [CommonAreaService],
})
export class CommonAreaModule {}
