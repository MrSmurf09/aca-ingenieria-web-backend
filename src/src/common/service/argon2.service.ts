// Libraries
import { Injectable, InternalServerErrorException, Logger, OnModuleInit } from '@nestjs/common';
import * as argon2 from 'argon2';

// Constants - Messages
import * as messageError from '../constants/services/argon2.json';
import { ARGON2_OPTIONS } from '../constants/services/argon2.constants';

@Injectable()
export class ArgonService implements OnModuleInit {
  private readonly logger = new Logger('ArgonService');
  private dummyHash = '';

  // The dummy hash lets `login` spend the same time on unknown accounts as on known ones.
  async onModuleInit(): Promise<void> {
    this.dummyHash = await argon2.hash('dummy-password-for-constant-time-login', ARGON2_OPTIONS);
  }

  async comparePasswords(password: string, hashedPassword: string): Promise<boolean> {
    try {
      return await argon2.verify(hashedPassword, password);
    } catch (error) {
      this.logger.error(error);
      throw new InternalServerErrorException(messageError.comparePasswords);
    }
  }

  async hashPassword(password: string): Promise<string> {
    try {
      return await argon2.hash(password, ARGON2_OPTIONS);
    } catch (error) {
      this.logger.error(error);
      throw new InternalServerErrorException(messageError.hashPassword);
    }
  }

  // True when the stored hash is weaker than the current parameters (or is not argon2id).
  needsRehash(hashedPassword: string): boolean {
    return argon2.needsRehash(hashedPassword, ARGON2_OPTIONS);
  }

  async verifyDummy(password: string): Promise<void> {
    await argon2.verify(this.dummyHash, password).catch(() => false);
  }
}
