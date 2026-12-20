// libraries
import { Global, Inject, Module, OnApplicationShutdown } from '@nestjs/common';
import Redis from 'ioredis';

// constants
import { REDIS_CLIENT, REDIS_URL_ENV } from '../constants/global/redis.constants';

// services
import { EnvironmentService } from '../service/environment.service';

/**
 * One ioredis client for everything that reads or writes Redis directly (cache, readiness). The queues (BullMQ)
 * open their own connections from the same URL because they need different client options. The URL is required:
 * the app fails at startup without it, like `SECRET_KEY`.
 */
@Global()
@Module({
  providers: [
    EnvironmentService,
    {
      provide: REDIS_CLIENT,
      useFactory: async (environmentService: EnvironmentService): Promise<Redis> => {
        // Commands fail fast while Redis is down instead of queueing forever, so callers can fall back (cache) or
        // skip (queue enqueue) without hanging the request.
        const client = new Redis(environmentService.getRequired(REDIS_URL_ENV), {
          enableOfflineQueue: false,
          maxRetriesPerRequest: 1,
          connectTimeout: 2000,
        });
        // Gives the first connection a moment so the first commands do not fail, but an outage at start never blocks
        // the app: ioredis keeps retrying in the background and callers handle the errors meanwhile.
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, 2000);
          client.once('ready', () => {
            clearTimeout(timer);
            resolve();
          });
        });
        // Without a listener an outage would throw an unhandled 'error' event; failures surface on each command.
        client.on('error', () => undefined);
        return client;
      },
      inject: [EnvironmentService],
    },
  ],
  exports: [REDIS_CLIENT],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(@Inject(REDIS_CLIENT) private readonly client: Redis) {}

  async onApplicationShutdown(): Promise<void> {
    if (this.client.status !== 'end') await this.client.quit().catch(() => this.client.disconnect());
  }
}
