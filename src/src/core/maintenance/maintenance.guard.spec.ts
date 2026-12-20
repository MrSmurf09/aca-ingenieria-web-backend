// libraries
import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

// services
import { MaintenanceGuard } from './maintenance.guard';
import { MaintenanceService } from './maintenance.service';
import { EnvironmentService } from '../../common/service/environment.service';

// exceptions
import { AppException } from '../../common/exceptions/app.exception';

// constants
import { MAINTENANCE_BYPASS_SECRET_KEY } from './constants/maintenance.constants';

const SECRET = 'a-maintenance-bypass-secret-of-32+chars'; // pragma: allowlist secret

describe('MaintenanceGuard', () => {
  const getState = vi.fn();
  const maintenanceService = { getState } as unknown as MaintenanceService;

  const environment = (secret: string) => {
    const service = new EnvironmentService();
    vi.spyOn(service, 'get').mockImplementation((key) => (key === MAINTENANCE_BYPASS_SECRET_KEY ? secret : ''));
    return service;
  };

  const context = (header?: string | string[], skip = false) =>
    ({
      getHandler: () => 'handler',
      getClass: () => 'class',
      switchToHttp: () => ({
        getRequest: () => ({ headers: header === undefined ? {} : { 'maintenance-bypass': header } }),
      }),
      skip,
    }) as unknown as ExecutionContext;

  const reflector = {
    getAllAndOverride: (_key: string, targets: unknown[]) => targets.length > 0 && skipRoutes,
  } as unknown as Reflector;
  let skipRoutes = false;

  beforeEach(() => {
    getState.mockReset();
    skipRoutes = false;
  });

  it('lets everything through while the maintenance is off', async () => {
    getState.mockResolvedValue({ enabled: false, retryAfterSeconds: 300 });

    await expect(
      new MaintenanceGuard(reflector, maintenanceService, environment('')).canActivate(context())
    ).resolves.toBe(true);
  });

  it('answers 503 with the retry seconds while it is on', async () => {
    getState.mockResolvedValue({ enabled: true, retryAfterSeconds: 90 });
    const guard = new MaintenanceGuard(reflector, maintenanceService, environment(''));

    const error = await guard.canActivate(context()).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(AppException);
    expect((error as AppException).getStatus()).toBe(503);
    expect((error as AppException).code).toBe('MAINTENANCE-001');
    expect((error as AppException).settings).toMatchObject({ retryAfterSeconds: 90, expected: true });
  });

  it('does not read the switch on routes marked with @SkipMaintenance()', async () => {
    skipRoutes = true;
    const guard = new MaintenanceGuard(reflector, maintenanceService, environment(''));

    await expect(guard.canActivate(context())).resolves.toBe(true);
    expect(getState).not.toHaveBeenCalled();
  });

  describe('bypass', () => {
    beforeEach(() => getState.mockResolvedValue({ enabled: true, retryAfterSeconds: 300 }));

    it('lets the request through with the right header', async () => {
      const guard = new MaintenanceGuard(reflector, maintenanceService, environment(SECRET));

      await expect(guard.canActivate(context(SECRET))).resolves.toBe(true);
    });

    it.each([
      ['a wrong secret', 'wrong-secret'],
      ['no header', undefined],
      ['a repeated header', [SECRET, SECRET]],
    ])('is closed with %s', async (_name, header) => {
      const guard = new MaintenanceGuard(reflector, maintenanceService, environment(SECRET));

      await expect(guard.canActivate(context(header))).rejects.toBeInstanceOf(AppException);
    });

    it('is ignored when no secret is configured', async () => {
      const guard = new MaintenanceGuard(reflector, maintenanceService, environment(''));

      await expect(guard.canActivate(context(''))).rejects.toBeInstanceOf(AppException);
    });

    it('refuses to start with a secret shorter than 32 characters', () => {
      expect(() => new MaintenanceGuard(reflector, maintenanceService, environment('too-short'))).toThrow(
        MAINTENANCE_BYPASS_SECRET_KEY
      );
    });
  });
});
