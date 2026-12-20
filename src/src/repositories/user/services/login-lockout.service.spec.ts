import { HttpException } from '@nestjs/common';
import { DataSource } from 'typeorm';

import { LoginLockoutService } from './login-lockout.service';
import { UserRepository } from '../repositories/user.repository';

type UserRow = { failedLoginAttempts: number; lockoutCount: number; lockedUntil: Date | null };

describe('LoginLockoutService', () => {
  let user: UserRow;
  let service: LoginLockoutService;
  const now = new Date('2026-10-20T12:00:00Z').getTime();

  beforeEach(() => {
    vi.useFakeTimers().setSystemTime(now);
    user = { failedLoginAttempts: 0, lockoutCount: 0, lockedUntil: null };
    const manager = {
      createQueryBuilder: () => ({
        setLock: () => ({ where: () => ({ getOne: () => Promise.resolve(user) }) }),
      }),
      getRepository: () => ({ update: (_id: number, data: Partial<UserRow>) => Object.assign(user, data) }),
    };
    const dataSource = {
      createQueryRunner: () => ({
        connect: vi.fn(),
        startTransaction: vi.fn(),
        commitTransaction: vi.fn(),
        rollbackTransaction: vi.fn(),
        release: vi.fn(),
        manager,
      }),
    } as unknown as DataSource;
    const userRepository = {
      updateById: vi.fn().mockImplementation((_w: unknown, data: Partial<UserRow>) => Object.assign(user, data)),
    } as unknown as UserRepository;
    service = new LoginLockoutService(dataSource, userRepository);
  });

  afterEach(() => vi.useRealTimers());

  const fail = async (times: number) => {
    for (let i = 0; i < times; i++) await service.registerFailedAttempt(1);
  };

  it('counts failures and locks the account on the 5th for 3 minutes', async () => {
    await fail(4);
    expect(user.lockedUntil).toBeNull();
    expect(user.failedLoginAttempts).toBe(4);

    await fail(1);
    expect(user.lockedUntil?.getTime()).toBe(now + 3 * 60 * 1000);
    expect(user.failedLoginAttempts).toBe(0);
    expect(user.lockoutCount).toBe(1);
  });

  it('doubles each new lockout (3, 6, 12 minutes) and caps it at 4x (AC13)', async () => {
    const minutes: number[] = [];
    for (let lock = 0; lock < 4; lock++) {
      user.lockedUntil = null;
      await fail(5);
      minutes.push(((user.lockedUntil as Date | null)!.getTime() - now) / 60000);
    }
    expect(minutes).toEqual([3, 6, 12, 12]);
  });

  it('does not count attempts while the account is already locked', async () => {
    await fail(5);
    const lockedUntil = user.lockedUntil;
    await fail(3);
    expect(user.failedLoginAttempts).toBe(0);
    expect(user.lockedUntil).toBe(lockedUntil);
  });

  it('assertNotLocked throws a 429 with the wait time while locked and lets the user in after it', async () => {
    await fail(5);

    try {
      service.assertNotLocked(user);
      throw new Error('should have thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(HttpException);
      expect((error as HttpException).getStatus()).toBe(429);
      expect((error as HttpException).getResponse()).toMatchObject({ retryAfterSeconds: 180 });
    }

    vi.setSystemTime(now + 3 * 60 * 1000 + 1);
    expect(() => service.assertNotLocked(user)).not.toThrow();
  });

  it('a successful login resets every counter', async () => {
    await fail(5);
    await service.resetLockState(1);
    expect(user).toEqual({ failedLoginAttempts: 0, lockoutCount: 0, lockedUntil: null });
  });
});
