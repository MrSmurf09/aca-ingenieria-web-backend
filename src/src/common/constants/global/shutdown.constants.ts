// Graceful shutdown (SIGTERM/SIGINT). The drain delay lets the proxy see /ready = 503 and stop routing before the
// listener closes; the timeout is the hard deadline after which the process exits anyway. compose.yaml's
// stop_grace_period must stay above the timeout, or Docker kills the process first.
export const SHUTDOWN_DRAIN_DELAY_DEFAULT_MS = 5_000;
export const SHUTDOWN_TIMEOUT_DEFAULT_MS = 25_000;
export const SHUTDOWN_MAX_MS = 120_000;
// Body status of the 503 that /ready answers while the app drains; it is an expected answer, not a failure to report.
export const SHUTTING_DOWN_STATUS = 'shutting-down';
