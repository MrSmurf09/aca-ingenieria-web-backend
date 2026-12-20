// libraries
import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DataSource } from 'typeorm';

// constants
import {
  CLEANUP_CRON,
  CLEANUP_LOCK_KEY,
  DAY_IN_MS,
  FILE_RETENTION_DAYS,
} from '../../common/constants/global/cleanup.constants';

// idempotency
import { IDEMPOTENCY_STORE, IdempotencyStore } from '../../common/idempotency/idempotency.store';

// services
import { CodeSmsService } from '../../repositories/code-sms/code-sms.service';
import { RefreshTokenService } from '../../repositories/refresh-token/refresh-token.service';
import { FileService } from '../../repositories/file/file.service';

export type CleanupResult = 'done' | 'skipped' | 'failed';

/**
 * Nightly purge of refresh tokens, verification codes, idempotency keys and files that are no longer useful. Every replica fires the cron, but
 * a PostgreSQL advisory lock lets only one of them run. A failure is logged and never crashes the process.
 */
@Injectable()
export class CleanupTasks {
  private readonly logger = new Logger(CleanupTasks.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly refreshTokenService: RefreshTokenService,
    private readonly codeSmsService: CodeSmsService,
    private readonly fileService: FileService,
    @Inject(IDEMPOTENCY_STORE) private readonly idempotencyStore: IdempotencyStore
  ) {}

  @Cron(CLEANUP_CRON)
  async handleCron(): Promise<void> {
    await this.run();
  }

  async run(): Promise<CleanupResult> {
    // The lock belongs to a connection: take it, work and release it on the same one.
    const runner = this.dataSource.createQueryRunner();
    try {
      await runner.connect();
      const [row] = (await runner.query('SELECT pg_try_advisory_lock($1) AS locked', [CLEANUP_LOCK_KEY])) as {
        locked: boolean;
      }[];
      if (!row.locked) {
        this.logger.log('Cleanup skipped: another replica is running it');
        return 'skipped';
      }

      try {
        const tokens = await this.refreshTokenService.purgeExpired();
        const codes = await this.codeSmsService.purgeExpired();
        const keys = await this.idempotencyStore.purgeExpired();
        const files = await this.fileService.purgeDeletedBefore(new Date(Date.now() - FILE_RETENTION_DAYS * DAY_IN_MS));
        this.logger.log(
          `Cleanup done: ${tokens} refresh tokens, ${codes} codes, ${keys} idempotency keys and ${files} files deleted`
        );
        return 'done';
      } catch (error: unknown) {
        this.logger.error('Cleanup failed', error instanceof Error ? error.stack : String(error));
        return 'failed';
      } finally {
        await runner.query('SELECT pg_advisory_unlock($1)', [CLEANUP_LOCK_KEY]);
      }
    } catch (error: unknown) {
      this.logger.error('Cleanup could not start', error instanceof Error ? error.stack : String(error));
      return 'failed';
    } finally {
      await runner.release();
    }
  }
}
