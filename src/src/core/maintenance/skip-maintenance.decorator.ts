// libraries
import { SetMetadata } from '@nestjs/common';

// constants
import { SKIP_MAINTENANCE_KEY } from './constants/maintenance.constants';

// Keeps a handler (or a whole controller) answering while the maintenance mode is on.
export const SkipMaintenance = (): MethodDecorator & ClassDecorator => SetMetadata(SKIP_MAINTENANCE_KEY, true);
