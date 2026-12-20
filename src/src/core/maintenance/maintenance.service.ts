// libraries
import { Injectable, Logger } from '@nestjs/common';

// services
import { SystemConstantService } from '../../repositories/system-constant/system-constant.service';

// constants
import {
  MAINTENANCE_CACHE_TTL_MS,
  MAINTENANCE_DEFAULT_RETRY_SECONDS,
  MAINTENANCE_KEY,
  MAINTENANCE_MAX_RETRY_SECONDS,
} from './constants/maintenance.constants';

export interface MaintenanceState {
  enabled: boolean;
  retryAfterSeconds: number;
}

const MAINTENANCE_OFF: MaintenanceState = { enabled: false, retryAfterSeconds: MAINTENANCE_DEFAULT_RETRY_SECONDS };

// The switch is a row of `system_constants` changed by hand. Every request asks for it, so each instance keeps the last
// read in memory for MAINTENANCE_CACHE_TTL_MS: about one query per window instead of one per request.
@Injectable()
export class MaintenanceService {
  private readonly logger = new Logger(MaintenanceService.name);
  private state: MaintenanceState | null = null;
  private checkedAt = 0;
  private reading: Promise<MaintenanceState> | null = null;

  constructor(private readonly systemConstantService: SystemConstantService) {}

  async getState(): Promise<MaintenanceState> {
    if (this.state && Date.now() - this.checkedAt < MAINTENANCE_CACHE_TTL_MS) return this.state;

    // Requests that arrive while the row is being read share that one read.
    this.reading ??= this.read().finally(() => {
      this.reading = null;
    });
    return this.reading;
  }

  // Forgets the cached read, so the next request reads the row again (tests, and anything that edits the row itself).
  resetCache(): void {
    this.state = null;
    this.checkedAt = 0;
  }

  private async read(): Promise<MaintenanceState> {
    try {
      const row = await this.systemConstantService.findByKey(MAINTENANCE_KEY);
      this.state = row?.status
        ? { enabled: true, retryAfterSeconds: this.parseRetryAfter(row.value) }
        : MAINTENANCE_OFF;
    } catch (error) {
      // With the database unreachable the app is broken anyway (and /ready says so): keep the last known value, or
      // let requests through if there is none, instead of also closing the API on top of the real failure.
      this.logger.error(`Could not read the maintenance switch: ${error instanceof Error ? error.message : 'unknown'}`);
      this.state ??= MAINTENANCE_OFF;
    }
    this.checkedAt = Date.now();
    return this.state;
  }

  // Whole seconds between 1 and one day; anything else (empty, text, out of range) uses the default.
  private parseRetryAfter(value: string | null | undefined): number {
    const seconds = Number(value);
    const valid = value && Number.isInteger(seconds) && seconds >= 1 && seconds <= MAINTENANCE_MAX_RETRY_SECONDS;
    return valid ? seconds : MAINTENANCE_DEFAULT_RETRY_SECONDS;
  }
}
