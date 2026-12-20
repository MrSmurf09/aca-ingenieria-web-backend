// libraries
import { DataSource } from 'typeorm';

// testing
import { createTestApp, insertUser, resetDatabase } from '../../testing/create-test-app';
import { totpCode } from '../../testing/totp';

// services
import { UserMfaService } from './user-mfa.service';
import { SecretCipherService } from '../../common/service/secret-cipher.service';
import { ArgonService } from '../../common/service/argon2.service';

// migrations
import { CreateUserMfaTable1793369577634 } from '../../infrastructure/database/migrations/1793369577634-CreateUserMfaTable';
import { CreateMfaRecoveryCodeTable1793369578766 } from '../../infrastructure/database/migrations/1793369578766-CreateMfaRecoveryCodeTable';

// constant
import { MFA_RECOVERY_LOOKUP_LABEL, RECOVERY_CODE_COUNT } from '../../common/constants/global/mfa.constants';

interface MfaRow {
  secretEncrypted: string;
  confirmedAt: Date | null;
  lastUsedStep: string | null;
}

describe('UserMfa (integration)', () => {
  let close: () => Promise<void>;
  let dataSource: DataSource;
  let service: UserMfaService;
  let cipher: SecretCipherService;
  let argon: ArgonService;
  let userId: number;

  const mfaRow = async () =>
    (
      await dataSource.query<MfaRow[]>(
        'SELECT "secretEncrypted", "confirmedAt", "lastUsedStep" FROM "user_mfa" WHERE "userId" = $1',
        [userId]
      )
    )[0];

  // Starts a setup and confirms it with the code the authenticator would show; returns the secret and the codes.
  const enroll = async (): Promise<{ secret: string; recoveryCodes: string[] }> => {
    const secret = await service.startSetup(userId);
    const recoveryCodes = await service.confirmSetup(userId, totpCode(secret));
    if (!recoveryCodes) throw new Error('The setup was not confirmed.');
    return { secret, recoveryCodes };
  };

  beforeAll(async () => {
    const created = await createTestApp();
    dataSource = created.dataSource;
    service = created.app.get(UserMfaService);
    cipher = created.app.get(SecretCipherService);
    argon = created.app.get(ArgonService);
    close = () => created.app.close();
  });

  afterAll(async () => {
    await close();
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
    userId = (await insertUser(dataSource)).id;
  });

  describe('setup', () => {
    it('stores the secret encrypted: the column is not the Base32 secret (AC4)', async () => {
      const secret = await service.startSetup(userId);

      const row = await mfaRow();
      expect(secret).toMatch(/^[A-Z2-7]{32}$/);
      expect(row.secretEncrypted).not.toContain(secret);
      expect(row.secretEncrypted.startsWith('v1:')).toBe(true);
      expect(cipher.decrypt(row.secretEncrypted, String(userId))).toBe(secret);
      expect(() => cipher.decrypt(row.secretEncrypted, String(userId + 1))).toThrow();
      expect(row.confirmedAt).toBeNull();
    });

    it('is not enrolled until the setup is confirmed, and a new setup replaces the pending one', async () => {
      const first = await service.startSetup(userId);
      const second = await service.startSetup(userId);

      expect(second).not.toBe(first);
      expect(await service.isEnrolled(userId)).toBe(false);
      expect(await dataSource.query('SELECT 1 FROM "user_mfa" WHERE "userId" = $1', [userId])).toHaveLength(1);
      expect(await service.confirmSetup(userId, totpCode(first))).toBeNull();
    });

    it('keeps the setup pending when the confirmation code is wrong', async () => {
      const secret = await service.startSetup(userId);
      const wrong = totpCode(secret) === '000000' ? '000001' : '000000';

      expect(await service.confirmSetup(userId, wrong)).toBeNull();
      expect(await service.isEnrolled(userId)).toBe(false);
    });

    it('answers null when there is no setup in progress', async () => {
      expect(await service.confirmSetup(userId, '123456')).toBeNull();
    });

    it('enrolls with the right code and returns the recovery codes once', async () => {
      const { recoveryCodes } = await enroll();

      expect(await service.isEnrolled(userId)).toBe(true);
      expect(recoveryCodes).toHaveLength(RECOVERY_CODE_COUNT);
      expect(new Set(recoveryCodes).size).toBe(RECOVERY_CODE_COUNT);
      for (const code of recoveryCodes) expect(code).toMatch(/^[A-Z2-7]{5}-[A-Z2-7]{5}$/);
      expect((await mfaRow()).confirmedAt).not.toBeNull();
    });
  });

  describe('verifying a code', () => {
    it('accepts a code once and refuses the same code in the same step (replay)', async () => {
      const { secret } = await enroll();
      // The confirmation consumed the current step: the next one is accepted, and only once.
      const next = totpCode(secret, 1);

      expect(await service.verifySecondFactor(userId, next)).toBe(true);
      expect(await service.verifySecondFactor(userId, next)).toBe(false);
    });

    it('refuses the code used to confirm the setup', async () => {
      const secret = await service.startSetup(userId);
      const code = totpCode(secret);
      await service.confirmSetup(userId, code);

      expect(await service.verifySecondFactor(userId, code)).toBe(false);
    });

    it('refuses an older step than the last one accepted', async () => {
      const { secret } = await enroll();

      expect(await service.verifySecondFactor(userId, totpCode(secret, 1))).toBe(true);
      expect(await service.verifySecondFactor(userId, totpCode(secret, 0))).toBe(false);
    });

    it('refuses a malformed code and an account that is not enrolled', async () => {
      await enroll();

      expect(await service.verifySecondFactor(userId, '12')).toBe(false);
      expect(await service.verifySecondFactor(userId, 'not a code')).toBe(false);
      expect(await service.verifySecondFactor(userId + 1, '123456')).toBe(false);
    });

    it('does not let a pending, unconfirmed setup act as a second factor', async () => {
      const secret = await service.startSetup(userId);

      expect(await service.verifySecondFactor(userId, totpCode(secret))).toBe(false);
    });
  });

  describe('recovery codes', () => {
    it('stores only Argon2 hashes, never the code (AC4)', async () => {
      const { recoveryCodes } = await enroll();

      const rows = await dataSource.query<{ codeHash: string; usedAt: Date | null }[]>(
        'SELECT "codeHash", "usedAt" FROM "mfa_recovery_code" WHERE "userId" = $1',
        [userId]
      );
      expect(rows).toHaveLength(RECOVERY_CODE_COUNT);
      for (const row of rows) {
        expect(row.codeHash).toMatch(/^\$argon2id\$/);
        expect(row.usedAt).toBeNull();
        for (const code of recoveryCodes) expect(row.codeHash).not.toContain(code.replace('-', ''));
      }
    });

    it('works once, in any case and with or without the dash (AC4)', async () => {
      const { recoveryCodes } = await enroll();
      const [first] = recoveryCodes;

      expect(await service.verifySecondFactor(userId, first.toLowerCase().replace('-', ' '))).toBe(true);
      expect(await service.verifySecondFactor(userId, first)).toBe(false);
      expect(await service.remainingRecoveryCodes(userId)).toBe(RECOVERY_CODE_COUNT - 1);
    });

    it('refuses a code that was never issued', async () => {
      await enroll();

      expect(await service.verifySecondFactor(userId, 'AAAAA-AAAAA')).toBe(false);
      expect(await service.remainingRecoveryCodes(userId)).toBe(RECOVERY_CODE_COUNT);
    });

    it('regenerating invalidates the previous set', async () => {
      const { recoveryCodes } = await enroll();

      const regenerated = await service.regenerateRecoveryCodes(userId);

      expect(regenerated).toHaveLength(RECOVERY_CODE_COUNT);
      expect(await service.verifySecondFactor(userId, recoveryCodes[0])).toBe(false);
      expect(await service.verifySecondFactor(userId, regenerated[0])).toBe(true);
    });
  });

  describe('recovery code lookup (finding 3)', () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('stores a keyed lookup value beside the Argon2 hash, never the code or its plain hash', async () => {
      const { recoveryCodes } = await enroll();

      const rows = await dataSource.query<{ lookupHash: string }[]>(
        'SELECT "lookupHash" FROM "mfa_recovery_code" WHERE "userId" = $1',
        [userId]
      );
      expect(rows).toHaveLength(RECOVERY_CODE_COUNT);
      const expected = recoveryCodes.map((code) => cipher.keyedHash(MFA_RECOVERY_LOOKUP_LABEL, code.replace('-', '')));
      expect(rows.map((row) => row.lookupHash).sort()).toEqual([...expected].sort());
      for (const row of rows) {
        expect(row.lookupHash).toMatch(/^[0-9a-f]{64}$/);
        for (const code of recoveryCodes) expect(row.lookupHash).not.toContain(code.replace('-', ''));
      }
    });

    it('costs one Argon2 verification for a right code at any position, and none for an unknown code (AC5)', async () => {
      const { recoveryCodes } = await enroll();
      const compare = vi.spyOn(argon, 'comparePasswords');

      expect(await service.verifySecondFactor(userId, recoveryCodes[RECOVERY_CODE_COUNT - 1])).toBe(true);
      expect(compare).toHaveBeenCalledTimes(1);

      compare.mockClear();
      expect(await service.verifySecondFactor(userId, recoveryCodes[0])).toBe(true);
      expect(compare).toHaveBeenCalledTimes(1);

      compare.mockClear();
      expect(await service.verifySecondFactor(userId, 'AAAAA-AAAAA')).toBe(false);
      expect(compare).not.toHaveBeenCalled();
    });

    it('still refuses a spent code without any Argon2 work', async () => {
      const { recoveryCodes } = await enroll();
      await service.verifySecondFactor(userId, recoveryCodes[3]);
      const compare = vi.spyOn(argon, 'comparePasswords');

      expect(await service.verifySecondFactor(userId, recoveryCodes[3])).toBe(false);
      expect(compare).not.toHaveBeenCalled();
    });

    it('does not accept a code whose lookup value belongs to another account', async () => {
      const { recoveryCodes } = await enroll();
      const other = (await insertUser(dataSource, { email: 'grace.hopper@example.com' })).id;
      await service.startSetup(other);
      await dataSource.query('UPDATE "user_mfa" SET "confirmedAt" = now() WHERE "userId" = $1', [other]);

      expect(await service.verifySecondFactor(other, recoveryCodes[0])).toBe(false);
    });

    it('a regenerated set carries its own lookup values and the old ones are gone', async () => {
      const { recoveryCodes } = await enroll();
      const regenerated = await service.regenerateRecoveryCodes(userId);

      const rows = await dataSource.query<{ lookupHash: string }[]>(
        'SELECT "lookupHash" FROM "mfa_recovery_code" WHERE "userId" = $1',
        [userId]
      );
      const lookups = rows.map((row) => row.lookupHash);
      expect(lookups).toHaveLength(RECOVERY_CODE_COUNT);
      expect(lookups).toContain(cipher.keyedHash(MFA_RECOVERY_LOOKUP_LABEL, regenerated[0].replace('-', '')));
      expect(lookups).not.toContain(cipher.keyedHash(MFA_RECOVERY_LOOKUP_LABEL, recoveryCodes[0].replace('-', '')));
    });
  });

  describe('disable', () => {
    it('removes the secret and the recovery codes', async () => {
      const { recoveryCodes } = await enroll();

      await service.disable(userId);

      expect(await service.isEnrolled(userId)).toBe(false);
      expect(await mfaRow()).toBeUndefined();
      expect(await service.remainingRecoveryCodes(userId)).toBe(0);
      expect(await service.verifySecondFactor(userId, recoveryCodes[0])).toBe(false);
    });
  });

  describe('tables (AC4)', () => {
    it('the migrations create both with the columns the entities read', async () => {
      const columns = await dataSource.query<{ table_name: string; column_name: string }[]>(
        `SELECT table_name, column_name FROM information_schema.columns
         WHERE table_name IN ('user_mfa', 'mfa_recovery_code')`
      );
      const byTable = (table: string) =>
        columns
          .filter((column) => column.table_name === table)
          .map((column) => column.column_name)
          .sort();

      expect(byTable('user_mfa')).toEqual(
        ['confirmedAt', 'createdAt', 'deletedAt', 'id', 'lastUsedStep', 'secretEncrypted', 'updatedAt', 'userId'].sort()
      );
      expect(byTable('mfa_recovery_code')).toEqual(
        ['codeHash', 'createdAt', 'deletedAt', 'id', 'lookupHash', 'updatedAt', 'usedAt', 'userId'].sort()
      );
    });

    it('revert and run again cleanly: down() drops each table and up() recreates it', async () => {
      const queryRunner = dataSource.createQueryRunner();
      const recovery = new CreateMfaRecoveryCodeTable1793369578766();
      const mfa = new CreateUserMfaTable1793369577634();
      try {
        // Reverse order of creation, then forward again.
        await recovery.down(queryRunner);
        await mfa.down(queryRunner);
        expect(await queryRunner.hasTable('mfa_recovery_code')).toBe(false);
        expect(await queryRunner.hasTable('user_mfa')).toBe(false);

        await mfa.up(queryRunner);
        await recovery.up(queryRunner);
        await mfa.up(queryRunner);
        await recovery.up(queryRunner);
        expect(await queryRunner.hasTable('user_mfa')).toBe(true);
        expect(await queryRunner.hasTable('mfa_recovery_code')).toBe(true);
        expect(await queryRunner.hasColumn('mfa_recovery_code', 'lookupHash')).toBe(true);
        const table = await queryRunner.getTable('mfa_recovery_code');
        expect(table?.indices.map((index) => index.name)).toContain('IDX_mfa_recovery_code_lookup');
      } finally {
        await queryRunner.release();
      }
    });
  });
});
