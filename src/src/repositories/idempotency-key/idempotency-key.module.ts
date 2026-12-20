// libraries
import { Global, Module } from '@nestjs/common';

// constants
import {
  IDEMPOTENCY_DRIVERS,
  IDEMPOTENCY_DRIVER_ENV,
  IdempotencyDriver,
} from '../../common/constants/global/idempotency.constants';

// idempotency
import { IDEMPOTENCY_STORE, IdempotencyStore } from '../../common/idempotency/idempotency.store';
import { RedisIdempotencyStore } from '../../common/idempotency/redis-idempotency.store';

// services
import { EnvironmentService } from '../../common/service/environment.service';

// services
import { IdempotencyKeyService } from './idempotency-key.service';

// repositories
import { IdempotencyKeyRepository } from './repositories/idempotency-key.repository';

// Global: any controller can use @Idempotent() without importing this module.
@Global()
@Module({
  providers: [
    IdempotencyKeyRepository,
    IdempotencyKeyService,
    RedisIdempotencyStore,
    {
      provide: IDEMPOTENCY_STORE,
      // PostgreSQL by default (durable, no behavior change); `redis` keeps the keys in Redis with a TTL.
      useFactory: (
        environmentService: EnvironmentService,
        postgresStore: IdempotencyKeyService,
        redisStore: RedisIdempotencyStore
      ): IdempotencyStore => {
        const driver = environmentService.get(IDEMPOTENCY_DRIVER_ENV) || 'postgres';
        if (!(IDEMPOTENCY_DRIVERS as readonly string[]).includes(driver)) {
          throw new Error(
            `Environment variable ${IDEMPOTENCY_DRIVER_ENV} must be one of: ${IDEMPOTENCY_DRIVERS.join(', ')}.`
          );
        }
        return (driver as IdempotencyDriver) === 'redis' ? redisStore : postgresStore;
      },
      inject: [EnvironmentService, IdempotencyKeyService, RedisIdempotencyStore],
    },
  ],
  exports: [IDEMPOTENCY_STORE],
})
export class IdempotencyKeyModule {}
