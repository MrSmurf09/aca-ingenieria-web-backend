// libraries
import { ServiceUnavailableException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import Redis from 'ioredis';

// services
import { HealthService } from './health.service';
import { ShutdownService } from '../../common/service/shutdown.service';

describe('HealthService', () => {
  const query = vi.fn();
  const ping = vi.fn();
  const shutdownService = { isShuttingDown: false };
  const service = new HealthService(
    { query } as unknown as DataSource,
    { ping } as unknown as Redis,
    shutdownService as unknown as ShutdownService
  );

  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(service['logger'], 'error').mockImplementation(() => undefined);
  });

  it('reports liveness without touching any dependency', () => {
    expect(service.check()).toEqual({ status: 'ok' });
    expect(query).not.toHaveBeenCalled();
    expect(ping).not.toHaveBeenCalled();
  });

  it('reports readiness when the database and Redis answer', async () => {
    query.mockResolvedValue([{ 1: 1 }]);
    ping.mockResolvedValue('PONG');

    await expect(service.ready()).resolves.toEqual({ status: 'ready', database: 'up', redis: 'up' });
    expect(query).toHaveBeenCalledWith('SELECT 1');
  });

  it('answers 503 without internal details when the database is down', async () => {
    query.mockRejectedValue(new Error('connect ECONNREFUSED 10.0.0.5:5432'));
    ping.mockResolvedValue('PONG');

    const error = await service.ready().catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ServiceUnavailableException);
    const body = (error as ServiceUnavailableException).getResponse();
    expect(body).toEqual({ status: 'unavailable', database: 'down', redis: 'up' });
    expect(JSON.stringify(body)).not.toContain('ECONNREFUSED');
  });

  it('answers 503 without internal details when Redis is down', async () => {
    query.mockResolvedValue([{ 1: 1 }]);
    ping.mockRejectedValue(new Error('connect ECONNREFUSED 10.0.0.6:6379'));

    const error = await service.ready().catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ServiceUnavailableException);
    const body = (error as ServiceUnavailableException).getResponse();
    expect(body).toEqual({ status: 'unavailable', database: 'up', redis: 'down' });
    expect(JSON.stringify(body)).not.toContain('ECONNREFUSED');
  });

  it('does not wait longer than the probe timeout for a Redis that never answers', async () => {
    query.mockResolvedValue([{ 1: 1 }]);
    ping.mockReturnValue(new Promise(() => undefined));
    vi.useFakeTimers();

    const result = service.ready().catch((caught: unknown) => caught);
    await vi.advanceTimersByTimeAsync(1000);
    vi.useRealTimers();

    const body = ((await result) as ServiceUnavailableException).getResponse();
    expect(body).toEqual({ status: 'unavailable', database: 'up', redis: 'down' });
  });
});
