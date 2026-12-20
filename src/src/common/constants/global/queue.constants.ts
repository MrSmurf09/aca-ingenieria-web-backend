// Name of the queue every transactional email goes through (see common/queue/).
export const EMAIL_QUEUE = 'email';

// Shape of the job `data`; bump it when the shape changes so a processor can reject jobs it does not understand.
export const EMAIL_JOB_VERSION = 1;

// A failed send is tried this many times in total, waiting 2x longer each time (the first wait is
// EMAIL_BACKOFF_DELAY_MS, overridable by the variable of the same name).
export const EMAIL_JOB_ATTEMPTS = 5;
export const EMAIL_BACKOFF_DELAY_DEFAULT_MS = 2000;

// Failed jobs stay this long in Redis for inspection; completed ones are removed at once (they held a code).
export const EMAIL_FAILED_JOB_RETENTION_SECONDS = 7 * 24 * 60 * 60;

export const EMAIL_WORKER_CONCURRENCY = 5;

// Enqueueing never holds a request longer than this when Redis does not answer.
export const EMAIL_ENQUEUE_TIMEOUT_MS = 2000;
