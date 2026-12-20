// libraries
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';

// services
import { UserMfaService } from '../repositories/user-mfa/user-mfa.service';

// testing
import { totpCode } from './totp';

export interface EnrolledMfa {
  secret: string;
  recoveryCodes: string[];
}

// Enrolls an account straight through the service (the HTTP setup is tested on its own).
export async function enrollMfa(app: INestApplication, userId: number): Promise<EnrolledMfa> {
  const service = app.get(UserMfaService);
  const secret = await service.startSetup(userId);
  const recoveryCodes = await service.confirmSetup(userId, totpCode(secret));
  if (!recoveryCodes) throw new Error('The test enrollment was not confirmed.');
  return { secret, recoveryCodes };
}

// A code the server accepts now: the replay guard remembers the last accepted step, so the tests that use several
// codes of one account start each from a clean slate.
export async function freshTotpCode(dataSource: DataSource, userId: number, secret: string): Promise<string> {
  await dataSource.query('UPDATE "user_mfa" SET "lastUsedStep" = NULL WHERE "userId" = $1', [userId]);
  return totpCode(secret);
}
