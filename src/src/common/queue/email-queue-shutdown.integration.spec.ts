// libraries
import { Queue } from 'bullmq';

// testing
import { createTestApp } from '../../testing/create-test-app';
import { getTestRedisUrl } from '../../testing/test-redis';

// constants
import { EMAIL_JOB_VERSION, EMAIL_QUEUE } from '../constants/global/queue.constants';

// services
import { NodemailerService } from '../service/nodemailer.service';

describe('Email queue on graceful shutdown (integration)', () => {
  // A second connection to the same queue: the application's own one closes with it.
  let inspector: Queue;

  beforeEach(async () => {
    inspector = new Queue(EMAIL_QUEUE, { connection: { url: getTestRedisUrl() } });
    await inspector.obliterate({ force: true });
  });

  afterEach(async () => {
    await inspector.close();
    vi.restoreAllMocks();
  });

  const job = (to: string) => ({ version: EMAIL_JOB_VERSION, to, params: {} });

  it('waits for the running job before closing and takes none afterwards (AC5)', async () => {
    const { app } = await createTestApp();
    let finished = false;
    let started!: () => void;
    const hasStarted = new Promise<void>((resolve) => (started = resolve));
    vi.spyOn(app.get(NodemailerService), 'sendEmail').mockImplementation(async () => {
      started();
      await new Promise((resolve) => setTimeout(resolve, 400));
      finished = true;
    });

    await inspector.add('welcome', job('first@example.com'));
    await hasStarted;

    await app.close();

    // close() returned only after the running job ended, and the worker is gone: a job added now is not taken.
    expect(finished).toBe(true);
    expect(await inspector.getCompletedCount()).toBe(1);
    await inspector.add('welcome', job('second@example.com'));
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(await inspector.getCompletedCount()).toBe(1);
    const waiting = await inspector.getJobs(['wait']);
    expect(waiting.map((waitingJob) => (waitingJob.data as { to: string }).to)).toEqual(['second@example.com']);
  });
});
