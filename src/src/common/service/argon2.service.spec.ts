import * as argon2 from 'argon2';

import { ArgonService } from './argon2.service';

describe('ArgonService', () => {
  let service: ArgonService;

  beforeAll(async () => {
    service = new ArgonService();
    await service.onModuleInit();
  });

  it('hashes with argon2id and the configured parameters', async () => {
    const hash = await service.hashPassword('Strong-password-1');
    expect(hash).toMatch(/^\$argon2id\$v=19\$m=65536,t=3,p=1\$/);
    await expect(service.comparePasswords('Strong-password-1', hash)).resolves.toBe(true);
    await expect(service.comparePasswords('wrong', hash)).resolves.toBe(false);
  });

  it('reports a weaker or different hash as needing a rehash', async () => {
    const weak = await argon2.hash('pw', { type: argon2.argon2id, memoryCost: 4096, timeCost: 2, parallelism: 1 });
    const argon2i = await argon2.hash('pw', { type: argon2.argon2i });
    const current = await service.hashPassword('pw');

    expect(service.needsRehash(weak)).toBe(true);
    expect(service.needsRehash(argon2i)).toBe(true);
    expect(service.needsRehash(current)).toBe(false);
  });

  it('verifyDummy never throws', async () => {
    await expect(service.verifyDummy('anything')).resolves.toBeUndefined();
  });
});
