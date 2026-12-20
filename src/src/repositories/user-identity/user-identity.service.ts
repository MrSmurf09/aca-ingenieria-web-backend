// libraries
import { Injectable } from '@nestjs/common';
import { QueryRunner } from 'typeorm';

// repositories
import { UserIdentityRepository } from './repositories/user-identity.repository';

// constant
import * as IDENTITY_PROVIDERS from '../../common/constants/global/identity-providers.json';

@Injectable()
export class UserIdentityService {
  constructor(private readonly userIdentityRepository: UserIdentityRepository) {}

  // The email/password sign-in is one identity among others. Safe to call twice. Login itself keeps reading
  // `users.password`: this table is read only by providers added later.
  ensurePassword(userId: number, queryRunner?: QueryRunner): Promise<void> {
    return this.userIdentityRepository.insertIfMissing(
      { userId, provider: IDENTITY_PROVIDERS.PASSWORD, providerUserId: String(userId) },
      queryRunner
    );
  }
}
