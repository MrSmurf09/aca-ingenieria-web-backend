// observability
import * as tracing from '../observability/tracing';

// services
import { EnvironmentService } from './environment.service';
import { ShutdownService } from './shutdown.service';

const environment = (values: Record<string, string>) =>
  ({
    getInt: (key: string, fallback: number) => (key in values ? Number(values[key]) : fallback),
  }) as unknown as EnvironmentService;

describe('ShutdownService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('turns not-ready at once and waits the drain delay before letting Nest close the server', async () => {
    const service = new ShutdownService(environment({ SHUTDOWN_DRAIN_DELAY_MS: '5000', SHUTDOWN_TIMEOUT_MS: '25000' }));
    let drained = false;

    const shutdown = service.beforeApplicationShutdown('SIGTERM').then(() => {
      drained = true;
    });
    expect(service.isShuttingDown).toBe(true);

    await vi.advanceTimersByTimeAsync(4999);
    expect(drained).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await shutdown;
    expect(drained).toBe(true);
    await service.onApplicationShutdown();
  });

  it('forces exit 1 when the sequence passes the deadline (AC10)', async () => {
    const service = new ShutdownService(environment({ SHUTDOWN_DRAIN_DELAY_MS: '0', SHUTDOWN_TIMEOUT_MS: '1000' }));
    const exit = vi.fn();
    service.exit = exit;

    await service.beforeApplicationShutdown('SIGTERM');
    await vi.advanceTimersByTimeAsync(1000);

    expect(exit).toHaveBeenCalledWith(1);
  });

  it('does not force the exit once the shutdown finished in time', async () => {
    const service = new ShutdownService(environment({ SHUTDOWN_DRAIN_DELAY_MS: '0', SHUTDOWN_TIMEOUT_MS: '1000' }));
    const exit = vi.fn();
    service.exit = exit;

    await service.beforeApplicationShutdown('SIGTERM');
    await service.onApplicationShutdown();
    await vi.advanceTimersByTimeAsync(5000);

    expect(exit).not.toHaveBeenCalled();
  });

  it('runs the sequence once when the signal arrives twice', async () => {
    const service = new ShutdownService(environment({ SHUTDOWN_DRAIN_DELAY_MS: '0', SHUTDOWN_TIMEOUT_MS: '1000' }));
    const exit = vi.fn();
    service.exit = exit;

    await service.beforeApplicationShutdown('SIGTERM');
    await service.beforeApplicationShutdown('SIGTERM');
    await vi.advanceTimersByTimeAsync(1000);

    expect(exit).toHaveBeenCalledTimes(1);
  });

  it('flushes the traces once the server has drained, and a failing flush does not stop the shutdown', async () => {
    const flush = vi.spyOn(tracing, 'shutdownTracing').mockRejectedValueOnce(new Error('collector down'));
    const service = new ShutdownService(environment({ SHUTDOWN_DRAIN_DELAY_MS: '0', SHUTDOWN_TIMEOUT_MS: '1000' }));

    await service.beforeApplicationShutdown('SIGTERM');
    await expect(service.onApplicationShutdown()).resolves.toBeUndefined();

    expect(flush).toHaveBeenCalledTimes(1);
    flush.mockRestore();
  });
});
