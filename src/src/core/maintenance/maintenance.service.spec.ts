// libraries
import type { Mocked } from 'vitest';

// services
import { MaintenanceService } from './maintenance.service';
import { SystemConstantService } from '../../repositories/system-constant/system-constant.service';

// entities
import { SystemConstantEntity } from '../../repositories/system-constant/entities/system-constant.entity';

// constants
import { MAINTENANCE_CACHE_TTL_MS, MAINTENANCE_KEY } from './constants/maintenance.constants';

describe('MaintenanceService', () => {
  let systemConstantService: Mocked<Pick<SystemConstantService, 'findByKey'>>;
  let service: MaintenanceService;

  const row = (status: boolean, value: string | null = null) =>
    ({ key: MAINTENANCE_KEY, status, value }) as SystemConstantEntity;

  beforeEach(() => {
    vi.useFakeTimers();
    systemConstantService = { findByKey: vi.fn() };
    service = new MaintenanceService(systemConstantService as unknown as SystemConstantService);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('is off when there is no row', async () => {
    systemConstantService.findByKey.mockResolvedValue(null);

    expect((await service.getState()).enabled).toBe(false);
  });

  it('is on when the row is active and reads the retry seconds from value', async () => {
    systemConstantService.findByKey.mockResolvedValue(row(true, '120'));

    expect(await service.getState()).toEqual({ enabled: true, retryAfterSeconds: 120 });
  });

  it.each([null, '', 'soon', '0', '-5', '1.5', '86401'])(
    'falls back to 300 seconds when value is %j',
    async (value) => {
      systemConstantService.findByKey.mockResolvedValue(row(true, value));

      expect((await service.getState()).retryAfterSeconds).toBe(300);
    }
  );

  it('uses the cached value inside the window and reads again after it', async () => {
    systemConstantService.findByKey.mockResolvedValueOnce(row(false)).mockResolvedValueOnce(row(true));

    expect((await service.getState()).enabled).toBe(false);
    vi.advanceTimersByTime(MAINTENANCE_CACHE_TTL_MS - 1);
    expect((await service.getState()).enabled).toBe(false);
    expect(systemConstantService.findByKey).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1);
    expect((await service.getState()).enabled).toBe(true);
    expect(systemConstantService.findByKey).toHaveBeenCalledTimes(2);
  });

  it('shares one read between concurrent requests', async () => {
    systemConstantService.findByKey.mockResolvedValue(row(true));

    await Promise.all([service.getState(), service.getState(), service.getState()]);

    expect(systemConstantService.findByKey).toHaveBeenCalledTimes(1);
  });

  it('keeps the last known value when the read fails', async () => {
    systemConstantService.findByKey.mockResolvedValueOnce(row(true, '60')).mockRejectedValueOnce(new Error('db down'));

    await service.getState();
    vi.advanceTimersByTime(MAINTENANCE_CACHE_TTL_MS);

    expect(await service.getState()).toEqual({ enabled: true, retryAfterSeconds: 60 });
  });

  it('lets requests through when the first read fails', async () => {
    systemConstantService.findByKey.mockRejectedValue(new Error('db down'));

    expect((await service.getState()).enabled).toBe(false);
  });

  it('reads again after resetCache', async () => {
    systemConstantService.findByKey.mockResolvedValueOnce(row(false)).mockResolvedValueOnce(row(true));

    await service.getState();
    service.resetCache();

    expect((await service.getState()).enabled).toBe(true);
  });
});
