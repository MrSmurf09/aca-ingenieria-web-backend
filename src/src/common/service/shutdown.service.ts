// libraries
import { BeforeApplicationShutdown, Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';

// services
import { EnvironmentService } from './environment.service';

// observability
import { closeSentry } from '../observability/sentry';
import { shutdownTracing } from '../observability/tracing';

// constants
import {
  SHUTDOWN_DRAIN_DELAY_DEFAULT_MS,
  SHUTDOWN_MAX_MS,
  SHUTDOWN_TIMEOUT_DEFAULT_MS,
} from '../constants/global/shutdown.constants';

// Nest's close order on a signal (main.ts enables the hooks): beforeApplicationShutdown → HTTP server closed
// (in-flight requests finish) → onApplicationShutdown (TypeORM closes its pool). This service runs the first step:
// /ready turns 503 at once, the drain delay passes, and a hard deadline guards the whole sequence.
@Injectable()
export class ShutdownService implements BeforeApplicationShutdown, OnApplicationShutdown {
  private readonly logger = new Logger(ShutdownService.name);
  private readonly drainDelayMs: number;
  private readonly timeoutMs: number;
  private shuttingDown = false;
  private deadline?: NodeJS.Timeout;

  // Replaceable in unit tests so the deadline can be checked without ending the test process.
  exit: (code: number) => void = (code) => process.exit(code);

  constructor(environmentService: EnvironmentService) {
    this.drainDelayMs = environmentService.getInt(
      'SHUTDOWN_DRAIN_DELAY_MS',
      SHUTDOWN_DRAIN_DELAY_DEFAULT_MS,
      0,
      SHUTDOWN_MAX_MS
    );
    this.timeoutMs = environmentService.getInt('SHUTDOWN_TIMEOUT_MS', SHUTDOWN_TIMEOUT_DEFAULT_MS, 1, SHUTDOWN_MAX_MS);
  }

  get isShuttingDown(): boolean {
    return this.shuttingDown;
  }

  async beforeApplicationShutdown(signal?: string): Promise<void> {
    if (this.shuttingDown) return;
    this.shuttingDown = true;
    this.logger.log(`Shutdown started (${signal ?? 'close'}): not ready, draining for ${this.drainDelayMs} ms`);

    this.deadline = setTimeout(() => {
      this.logger.error(`Shutdown did not finish within ${this.timeoutMs} ms: forcing exit`);
      this.exit(1);
    }, this.timeoutMs);
    this.deadline.unref();

    if (this.drainDelayMs > 0) await new Promise((resolve) => setTimeout(resolve, this.drainDelayMs));
  }

  // The HTTP server has drained here, so the last spans and error reports are sent before the process ends. The hard
  // deadline still covers a flush that hangs.
  async onApplicationShutdown(): Promise<void> {
    try {
      await Promise.all([shutdownTracing(), closeSentry()]);
    } catch (error: unknown) {
      this.logger.error(`Observability flush failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      clearTimeout(this.deadline);
    }
    if (this.shuttingDown) this.logger.log('Shutdown finished: server and database closed');
  }
}
