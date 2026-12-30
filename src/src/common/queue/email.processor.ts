// libraries
import { Logger } from '@nestjs/common';
import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Job, UnrecoverableError } from 'bullmq';

// constants
import { EMAIL_JOB_VERSION, EMAIL_QUEUE, EMAIL_WORKER_CONCURRENCY } from '../constants/global/queue.constants';

// services
import { NodemailerService } from '../service/nodemailer.service';

// interface
import { EmailJobData } from './email-job.interface';

// The worker of the email queue, in the same process as the API. A thrown error makes BullMQ retry with backoff.
@Processor(EMAIL_QUEUE, { concurrency: EMAIL_WORKER_CONCURRENCY })
export class EmailProcessor extends WorkerHost {
  private readonly logger = new Logger(EmailProcessor.name);

  constructor(private readonly nodemailerService: NodemailerService) {
    super();
  }

  async process(job: Job<EmailJobData>): Promise<void> {
    const { version, to, params, expiresAt } = job.data;
    // A job written by another version of the code: retrying cannot fix it.
    if (version !== EMAIL_JOB_VERSION) throw new UnrecoverableError(`Unsupported email job version ${version}`);
    if (expiresAt !== undefined && Date.now() > expiresAt) return;

    const { template, subject } = await this.nodemailerService.getHtmlTemplate(job.name, params);
    await this.nodemailerService.sendEmail(to, subject, template);
  }

  // Only the last attempt is logged as an error; the message never carries the recipient or the params. A job with an
  // expiry carries a code or a link that works for a while: once it has failed for good the job stays for diagnosis, but
  // without those params.
  @OnWorkerEvent('failed')
  async onFailed(job: Job<EmailJobData> | undefined, error: Error): Promise<void> {
    if (!job || job.attemptsMade < (job.opts.attempts ?? 1)) return;
    this.logger.error(`The ${job.name} email failed after ${job.attemptsMade} attempts: ${error.message}`);
    if (job.data.expiresAt !== undefined) await job.updateData({ ...job.data, params: {} });
  }
}
