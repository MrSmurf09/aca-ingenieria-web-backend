// libraries
import { Module } from '@nestjs/common';

// controller
import { ActionController } from './action.controller';

// services
import { ActionService } from './action.service';

// repositories
import { ActionRepository } from './repositories/action.repository';

@Module({
  controllers: [ActionController],
  providers: [ActionService, ActionRepository],
  exports: [ActionService],
})
export class ActionModule {}
