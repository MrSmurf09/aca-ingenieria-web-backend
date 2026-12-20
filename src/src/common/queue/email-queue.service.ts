// libraries
import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

// constants
import {
  EMAIL_BACKOFF_DELAY_DEFAULT_MS,
  EMAIL_ENQUEUE_TIMEOUT_MS,
  EMAIL_FAILED_JOB_RETENTION_SECONDS,
  EMAIL_JOB_ATTEMPTS,
  EMAIL_JOB_VERSION,
  EMAIL_QUEUE,
} from '../constants/global/queue.constants';

// services
import { EnvironmentService } from '../service/environment.service';

// interface
import { EmailJobData } from './email-job.interface';

@Injectable()
export class EmailQueueService {
  private readonly logger = new Logger(EmailQueueService.name);

  constructor(
    @InjectQueue(EMAIL_QUEUE) private readonly queue: Queue<EmailJobData>,
    private readonly environmentService: EnvironmentService
  ) {}

  /**
   * Queues one email. The job name is the template key, never anything per send. The caller never waits for the mail
   * server, and a Redis outage never fails the request: the error is logged (without the recipient or the params,
   * which can hold a code) and the email is lost, as it was before the queue when the process died.
   * `expiresInMinutes` makes the worker skip the job if it only runs after the value it carries stopped being valid.
   */
  async enqueue(
    template: string,
    to: string,
    params: Record<string, string | number> = {},
    expiresInMinutes?: number
  ): Promise<void> {
    const data: EmailJobData = {
      version: EMAIL_JOB_VERSION,
      to,
      params,
      ...(expiresInMinutes !== undefined && { expiresAt: Date.now() + expiresInMinutes * 60_000 }),
    };
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        this.queue.add(template, data, {
          attempts: EMAIL_JOB_ATTEMPTS,
          backoff: {
            type: 'exponential',
            delay: this.environmentService.getInt(
              'EMAIL_BACKOFF_DELAY_MS',
              EMAIL_BACKOFF_DELAY_DEFAULT_MS,
              1,
              3_600_000
            ),
          },
          removeOnComplete: true,
          removeOnFail: { age: EMAIL_FAILED_JOB_RETENTION_SECONDS },
        }),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('enqueue timeout')), EMAIL_ENQUEUE_TIMEOUT_MS);
        }),
      ]);
    } catch (error) {
      this.logger.error(`Could not enqueue the ${template} email`, error);
    } finally {
      clearTimeout(timer);
    }
  }
}
