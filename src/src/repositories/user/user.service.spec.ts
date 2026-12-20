import type { Mock } from 'vitest';
import { HttpStatus } from '@nestjs/common';
import { DataSource, QueryFailedError, QueryRunner } from 'typeorm';

import { UserIdentityService } from '../user-identity/user-identity.service';
import { UserService } from './user.service';
import { UserRepository } from './repositories/user.repository';
import { LoginLockoutService } from './services/login-lockout.service';

const newUser = { name: 'Test', nickName: 'tester', email: 'test@example.com', roleId: 2, passwordHash: 'hash' };

describe('UserService uniqueness', () => {
  let existing: { email: string; nickName: string }[];
  let create: Mock;
  let updateById: Mock;
  let ensurePassword: Mock;
  let runner: {
    connect: Mock;
    startTransaction: Mock;
    commitTransaction: Mock;
    rollbackTransaction: Mock;
    release: Mock;
  };
  let builder: { where: Mock; andWhere: Mock; getMany: Mock };
  let service: UserService;

  beforeEach(() => {
    existing = [];
    builder = {
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      getMany: vi.fn().mockImplementation(() => Promise.resolve(existing)),
    };
    create = vi.fn().mockResolvedValue({ ...newUser, id: 1 });
    updateById = vi.fn().mockResolvedValue(undefined);
    ensurePassword = vi.fn().mockResolvedValue(undefined);
    runner = {
      connect: vi.fn().mockResolvedValue(undefined),
      startTransaction: vi.fn().mockResolvedValue(undefined),
      commitTransaction: vi.fn().mockResolvedValue(undefined),
      rollbackTransaction: vi.fn().mockResolvedValue(undefined),
      release: vi.fn().mockResolvedValue(undefined),
    };

    service = new UserService(
      { createQueryRunner: () => runner } as unknown as DataSource,
      { find: () => builder, create, updateById } as unknown as UserRepository,
      {} as unknown as LoginLockoutService,
      { ensurePassword } as unknown as UserIdentityService
    );
  });

  it('creates the user when email and nickname are free', async () => {
    await expect(service.createForAdmin(newUser)).resolves.toMatchObject({ id: 1 });
    expect(create).toHaveBeenCalled();
  });

  it('stores the hash as the password, with the role, and marks the password as temporary', async () => {
    await service.createForAdmin(newUser);

    expect(create).toHaveBeenCalledWith(
      {
        name: 'Test',
        nickName: 'tester',
        email: 'test@example.com',
        roleId: 2,
        password: 'hash',
        mustChangePassword: true,
      },
      runner
    );
  });

  it('inserts the user and the identity on one query runner and commits once', async () => {
    await service.createForAdmin(newUser);

    expect(runner.startTransaction).toHaveBeenCalledTimes(1);
    expect(ensurePassword).toHaveBeenCalledWith(1, runner as unknown as QueryRunner);
    expect(runner.commitTransaction).toHaveBeenCalledTimes(1);
    expect(runner.rollbackTransaction).not.toHaveBeenCalled();
    expect(runner.release).toHaveBeenCalledTimes(1);
  });

  it('rolls back, releases and rethrows when the identity insert fails', async () => {
    const failure = new Error('identity failed');
    ensurePassword.mockRejectedValue(failure);

    await expect(service.createForAdmin(newUser)).rejects.toBe(failure);

    expect(runner.commitTransaction).not.toHaveBeenCalled();
    expect(runner.rollbackTransaction).toHaveBeenCalledTimes(1);
    expect(runner.release).toHaveBeenCalledTimes(1);
  });

  it('opens no transaction for a duplicate found before inserting', async () => {
    existing = [{ email: newUser.email, nickName: 'other' }];

    await expect(service.createForAdmin(newUser)).rejects.toMatchObject({ code: 'USER-001' });

    expect(runner.startTransaction).not.toHaveBeenCalled();
  });

  it('rejects a duplicated email with USER-001 and does not insert', async () => {
    existing = [{ email: newUser.email, nickName: 'other' }];

    await expect(service.createForAdmin(newUser)).rejects.toMatchObject({ code: 'USER-001' });
    expect(create).not.toHaveBeenCalled();
  });

  it('rejects a duplicated nickname with USER-002', async () => {
    existing = [{ email: 'other@example.com', nickName: newUser.nickName }];

    await expect(service.createForAdmin(newUser)).rejects.toMatchObject({ code: 'USER-002' });
  });

  it('turns a database unique violation (race condition) into a 409', async () => {
    const violation = new QueryFailedError('INSERT', [], {
      code: '23505',
      constraint: 'UQ_users_nickName',
    } as unknown as Error);
    create.mockRejectedValue(violation);

    const result = service.createForAdmin(newUser);

    await expect(result).rejects.toMatchObject({ code: 'USER-002', status: HttpStatus.CONFLICT });
  });

  it('re-throws unexpected database errors untouched', async () => {
    const failure = new Error('connection lost');
    create.mockRejectedValue(failure);

    await expect(service.createForAdmin(newUser)).rejects.toBe(failure);
  });

  it('excludes the user itself when updating, so keeping the own email is allowed', async () => {
    await expect(service.updateUser(7, { email: newUser.email })).resolves.toBe(true);

    expect(builder.andWhere).toHaveBeenCalledWith('id != :excludeId', { excludeId: 7 });
    expect(updateById).toHaveBeenCalled();
  });

  it('rejects updating to an email owned by another user', async () => {
    existing = [{ email: newUser.email, nickName: 'someone' }];

    await expect(service.updateUser(7, { email: newUser.email })).rejects.toMatchObject({ code: 'USER-001' });
    expect(updateById).not.toHaveBeenCalled();
  });

  it('skips the lookup when neither email nor nickname change', async () => {
    await service.updateUser(7, { name: 'New name' });

    expect(builder.getMany).not.toHaveBeenCalled();
  });

  // Regression (user-roles-permissions spec, Flow 23): the self-service update must never write a
  // password — that path skipped the current-password check, the lockout and the session revocation.
  it('never writes a password when updating basic data', async () => {
    await service.updateUser(7, { name: 'New name' });

    expect(updateById).toHaveBeenCalledWith({ id: 7 }, { name: 'New name' });
    expect(updateById.mock.calls[0][1]).not.toHaveProperty('password');
  });
});
