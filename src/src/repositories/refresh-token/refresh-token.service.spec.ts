import type { Mock, Mocked } from 'vitest';
import { HttpStatus } from '@nestjs/common';
import { createHash } from 'crypto';

import { RefreshTokenService } from './refresh-token.service';
import { RefreshTokenRepository } from './repositories/refresh-token.repository';
import { EnvironmentService } from '../../common/service/environment.service';

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

describe('RefreshTokenService', () => {
  let store: {
    id: number;
    userId: number;
    tokenHash: string;
    familyId: string;
    expiresAt: Date;
    revokedAt: Date | null;
  }[];
  let repository: Mocked<
    Pick<RefreshTokenRepository, 'create' | 'revokeIfActive' | 'revokeFamily' | 'revokeAllForUser'>
  > & {
    find: Mock;
  };
  let service: RefreshTokenService;

  beforeEach(() => {
    store = [];
    repository = {
      create: vi.fn().mockImplementation((data: Omit<(typeof store)[number], 'id' | 'revokedAt'>) => {
        const row = { id: store.length + 1, revokedAt: null, ...data };
        store.push(row);
        return Promise.resolve(row);
      }),
      find: vi.fn().mockImplementation(() => ({
        where: ({ tokenHash }: { tokenHash: string }) => ({
          getOne: () => Promise.resolve(store.find((row) => row.tokenHash === tokenHash) ?? null),
        }),
      })),
      revokeIfActive: vi.fn().mockImplementation((id: number) => {
        const row = store.find((r) => r.id === id);
        if (!row || row.revokedAt) return Promise.resolve(false);
        row.revokedAt = new Date();
        return Promise.resolve(true);
      }),
      revokeFamily: vi.fn().mockImplementation((familyId: string) => {
        store.filter((r) => r.familyId === familyId).forEach((r) => (r.revokedAt ??= new Date()));
        return Promise.resolve();
      }),
      revokeAllForUser: vi.fn().mockImplementation((userId: number) => {
        store.filter((r) => r.userId === userId).forEach((r) => (r.revokedAt ??= new Date()));
        return Promise.resolve();
      }),
    };
    service = new RefreshTokenService(repository as unknown as RefreshTokenRepository, new EnvironmentService());
  });

  it('issues a random token and stores only its SHA-256 hash', async () => {
    const { refreshToken } = await service.issue(1);

    expect(refreshToken).toHaveLength(43);
    expect(store[0].tokenHash).toBe(sha256(refreshToken));
    expect(JSON.stringify(store)).not.toContain(refreshToken);
    expect(store[0].expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('rotates: the old token is revoked and a new one of the same family works', async () => {
    const first = await service.issue(1);
    const second = await service.rotate(first.refreshToken);

    expect(second.userId).toBe(1);
    expect(second.refreshToken).not.toBe(first.refreshToken);
    expect(store[0].revokedAt).not.toBeNull();
    expect(store[1].familyId).toBe(store[0].familyId);
    await expect(service.rotate(second.refreshToken)).resolves.toMatchObject({ userId: 1 });
  });

  it('detects reuse of an already rotated token and revokes the whole family (AC4)', async () => {
    const first = await service.issue(1);
    const second = await service.rotate(first.refreshToken);

    await expect(service.rotate(first.refreshToken)).rejects.toMatchObject({
      code: 'AUTH-002',
      status: HttpStatus.UNAUTHORIZED,
    });
    // The token issued by the first rotation is revoked as well.
    await expect(service.rotate(second.refreshToken)).rejects.toMatchObject({
      code: 'AUTH-002',
      status: HttpStatus.UNAUTHORIZED,
    });
    expect(store.every((row) => row.revokedAt !== null)).toBe(true);
  });

  it('keeps the family expiry on rotation, so the session cannot be extended forever', async () => {
    const first = await service.issue(1);
    const second = await service.rotate(first.refreshToken);
    await service.rotate(second.refreshToken);

    expect(store[1].expiresAt).toEqual(store[0].expiresAt);
    expect(store[2].expiresAt).toEqual(store[0].expiresAt);
  });

  it('rejects an unknown token and an expired one with the same generic error', async () => {
    const unknown = service.rotate('x'.repeat(43));
    await expect(unknown).rejects.toMatchObject({ code: 'AUTH-002' });

    const { refreshToken } = await service.issue(1);
    store[0].expiresAt = new Date(Date.now() - 1000);
    await expect(service.rotate(refreshToken)).rejects.toMatchObject({ code: 'AUTH-002' });
  });

  it('revokes the family when two requests race with the same token', async () => {
    const { refreshToken } = await service.issue(1);
    repository.revokeIfActive.mockResolvedValueOnce(false);

    await expect(service.rotate(refreshToken)).rejects.toMatchObject({
      code: 'AUTH-002',
      status: HttpStatus.UNAUTHORIZED,
    });
    expect(repository.revokeFamily).toHaveBeenCalledWith(store[0].familyId);
  });

  it('logout only revokes tokens that belong to the user', async () => {
    const { refreshToken } = await service.issue(1);

    await service.revoke(refreshToken, 2);
    expect(store[0].revokedAt).toBeNull();

    await service.revoke(refreshToken, 1);
    expect(store[0].revokedAt).not.toBeNull();
  });
});
