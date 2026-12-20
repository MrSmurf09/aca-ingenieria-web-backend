// libraries
import { Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import Redis from 'ioredis';

// constants
import { REDIS_CLIENT } from '../../common/constants/global/redis.constants';
import { SHUTTING_DOWN_STATUS } from '../../common/constants/global/shutdown.constants';

// services
import { ShutdownService } from '../../common/service/shutdown.service';

// interface
import { HealthResponse, ReadyResponse } from './health.interface';

// A dependency that does not answer in this time counts as down, so a hung Redis cannot hang the probe.
const READY_PROBE_TIMEOUT_MS = 1000;

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(
    private readonly dataSource: DataSource,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly shutdownService: ShutdownService
  ) {}

  // Liveness: the process answers. It must stay cheap and never touch a dependency.
  check(): HealthResponse {
    return { status: 'ok' };
  }

  // Readiness: the dependencies answer. The body never carries internal details, only the log does.
  // During a graceful shutdown it answers 503 first, so the proxy stops routing here while requests drain.
  async ready(): Promise<ReadyResponse> {
    if (this.shutdownService.isShuttingDown) {
      throw new ServiceUnavailableException({ status: SHUTTING_DOWN_STATUS });
    }
    const [database, redis] = await Promise.all([
      this.probe(() => this.dataSource.query('SELECT 1')),
      this.probe(() => this.redis.ping()),
    ]);
    if (database === 'up' && redis === 'up') return { status: 'ready', database, redis };
    throw new ServiceUnavailableException({ status: 'unavailable', database, redis });
  }

  // One dependency check: `up` if it answers within the probe timeout, `down` otherwise (the error only goes to the log).
  private async probe(check: () => Promise<unknown>): Promise<'up' | 'down'> {
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        check(),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('probe timeout')), READY_PROBE_TIMEOUT_MS);
        }),
      ]);
      return 'up';
    } catch (error: unknown) {
      this.logger.error(error);
      return 'down';
    } finally {
      clearTimeout(timer);
    }
  }
}
