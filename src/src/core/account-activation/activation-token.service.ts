// libraries
import { Inject, Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import Redis from 'ioredis';

// constants
import { REDIS_CLIENT } from '../../common/constants/global/redis.constants';
import {
  ACTIVATION_TOKEN_BYTES,
  ACTIVATION_TOKEN_PREFIX,
  ACTIVATION_TTL_SECONDS,
  ACTIVATION_USER_PREFIX,
} from '../../common/constants/global/activation.constants';

// One live token per person: issuing a new one removes the previous one in the same atomic step.
const ISSUE_SCRIPT = `
local previous = redis.call('GET', KEYS[2])
if previous then redis.call('DEL', ARGV[3] .. previous) end
redis.call('SET', KEYS[1], ARGV[1], 'EX', ARGV[2])
redis.call('SET', KEYS[2], ARGV[4], 'EX', ARGV[2])
return 1
`;

/**
 * The link an invitation carries. The token is random and opaque; only its SHA-256 lives in Redis, next to the user id,
 * for 48 hours. It works once: `redeem` reads and deletes it in one command, so of two simultaneous uses only one wins.
 * Redis errors propagate: fail closed.
 */
@Injectable()
export class ActivationTokenService {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async issue(userId: number): Promise<string> {
    const token = randomBytes(ACTIVATION_TOKEN_BYTES).toString('base64url');
    const hash = this.hashOf(token);
    await this.redis.eval(
      ISSUE_SCRIPT,
      2,
      `${ACTIVATION_TOKEN_PREFIX}${hash}`,
      this.userKeyOf(userId),
      String(userId),
      ACTIVATION_TTL_SECONDS,
      ACTIVATION_TOKEN_PREFIX,
      hash
    );
    return token;
  }

  // The user the token belongs to, or null when it is unknown, expired or already used. Consumes it.
  async redeem(token: string): Promise<number | null> {
    const stored = await this.redis.getdel(`${ACTIVATION_TOKEN_PREFIX}${this.hashOf(token)}`);
    if (!stored) return null;
    const userId = Number(stored);
    await this.redis.del(this.userKeyOf(userId));
    return Number.isInteger(userId) ? userId : null;
  }

  // Cancels the person's pending link, if any (a temporary password replaces it).
  async revokeFor(userId: number): Promise<void> {
    const hash = await this.redis.getdel(this.userKeyOf(userId));
    if (hash) await this.redis.del(`${ACTIVATION_TOKEN_PREFIX}${hash}`);
  }

  private userKeyOf(userId: number): string {
    return `${ACTIVATION_USER_PREFIX}${userId}`;
  }

  private hashOf(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
