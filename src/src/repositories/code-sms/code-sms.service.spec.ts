import { CodeSmsService } from './code-sms.service';
import { CodeSmsRepository } from './repositories/code-sms.repository';

type CodeRow = { id: number; userId: number; code: string; expiresAt: Date; attempts: number };

describe('CodeSmsService', () => {
  let rows: CodeRow[];
  let service: CodeSmsService;

  beforeEach(() => {
    rows = [];
    const repository = {
      delete: vi.fn().mockImplementation(({ userId }: { userId: number }) => {
        rows = rows.filter((row) => row.userId !== userId);
        return Promise.resolve();
      }),
      create: vi.fn().mockImplementation((data: Omit<CodeRow, 'id' | 'attempts'>) => {
        rows.push({ id: rows.length + 1, attempts: 0, ...data });
        return Promise.resolve();
      }),
      find: () => ({
        where: ({ userId }: { userId: number }) => ({
          getOne: () => Promise.resolve(rows.find((row) => row.userId === userId) ?? null),
        }),
      }),
      updateById: vi.fn().mockImplementation(({ id }: { id: number }) => {
        rows.find((row) => row.id === id)!.attempts += 1;
        return Promise.resolve();
      }),
    } as unknown as CodeSmsRepository;
    service = new CodeSmsService(repository);
  });

  it('keeps only the latest code and gives it a 10-minute expiry', async () => {
    await service.createCode(1, '111111');
    await service.createCode(1, '222222');

    expect(rows).toHaveLength(1);
    expect(rows[0].code).toBe('222222');
    expect(rows[0].expiresAt.getTime()).toBeGreaterThan(Date.now() + 9 * 60 * 1000);
    await expect(service.verifyCode(1, '111111')).resolves.toBe(false);
  });

  it('accepts the right code', async () => {
    await service.createCode(1, '123456');
    await expect(service.verifyCode(1, '123456')).resolves.toBe(true);
  });

  it('rejects an expired code and removes it (AC9)', async () => {
    await service.createCode(1, '123456');
    rows[0].expiresAt = new Date(Date.now() - 1000);

    await expect(service.verifyCode(1, '123456')).resolves.toBe(false);
    expect(rows).toHaveLength(0);
  });

  it('destroys the code after 5 wrong tries, even if the right one comes next (AC9)', async () => {
    await service.createCode(1, '123456');

    for (let i = 0; i < 5; i++) await expect(service.verifyCode(1, '000000')).resolves.toBe(false);

    await expect(service.verifyCode(1, '123456')).resolves.toBe(false);
    expect(rows).toHaveLength(0);
  });

  it('rejects a user without a code', async () => {
    await expect(service.verifyCode(9, '123456')).resolves.toBe(false);
  });
});
