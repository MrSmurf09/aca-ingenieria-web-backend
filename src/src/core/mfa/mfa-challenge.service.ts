// libraries
import { Inject, Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import Redis from 'ioredis';

// interface
import { IssuedMfaChallenge, MfaChallenge, MfaFirstFactor } from './mfa.interface';

// constants
import { REDIS_CLIENT } from '../../common/constants/global/redis.constants';
import {
  MFA_CHALLENGE_MAX_ATTEMPTS,
  MFA_CHALLENGE_PREFIX,
  MFA_CHALLENGE_TTL_SECONDS,
} from '../../common/constants/global/mfa.constants';

// Reserves one attempt BEFORE the code is checked: one atomic step, so parallel requests holding one challenge can never
// evaluate more codes than the limit. Answers 1 when the attempt is granted, 0 when the challenge is gone or used up.
// It does not delete at the limit: the last attempt may still be the right code.
const RESERVE_ATTEMPT_SCRIPT = `
if redis.call('EXISTS', KEYS[1]) == 0 then return 0 end
local attempts = redis.call('HINCRBY', KEYS[1], 'attempts', 1)
if attempts > tonumber(ARGV[1]) then return 0 end
return 1
`;

// After a wrong code: deletes the challenge once every attempt is spent. Never creates a key that expired.
const REGISTER_FAILURE_SCRIPT = `
if redis.call('EXISTS', KEYS[1]) == 0 then return 0 end
local attempts = redis.call('HINCRBY', KEYS[1], 'attempts', 0)
if attempts >= tonumber(ARGV[1]) then redis.call('DEL', KEYS[1]) end
return attempts
`;

/**
 * The challenge between the first and the second factor. The token is random and opaque (never a JWT: the JWT guard
 * accepts anything signed with SECRET_KEY that carries an `id`, so a signed challenge could pass as an access token)
 * and only its SHA-256 lives in Redis, so a Redis dump does not hand out usable challenges. It expires after 300
 * seconds, dies at the fifth wrong code and works once. Redis errors propagate: the login must fail closed.
 */
@Injectable()
export class MfaChallengeService {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async issue(userId: number, method: MfaFirstFactor): Promise<IssuedMfaChallenge> {
    const challengeToken = randomBytes(32).toString('base64url');
    const key = this.keyOf(challengeToken);
    await this.redis
      .multi()
      .hset(key, { userId: String(userId), method, attempts: '0' })
      .expire(key, MFA_CHALLENGE_TTL_SECONDS)
      .exec();
    return { challengeToken, expiresInSeconds: MFA_CHALLENGE_TTL_SECONDS };
  }

  async find(challengeToken: string): Promise<MfaChallenge | null> {
    const stored = await this.redis.hgetall(this.keyOf(challengeToken));
    if (!stored.userId || (stored.method !== 'pwd' && stored.method !== 'otp')) return null;
    return { userId: Number(stored.userId), method: stored.method };
  }

  async reserveAttempt(challengeToken: string): Promise<boolean> {
    const granted = await this.redis.eval(
      RESERVE_ATTEMPT_SCRIPT,
      1,
      this.keyOf(challengeToken),
      MFA_CHALLENGE_MAX_ATTEMPTS
    );
    return granted === 1;
  }

  // The attempt was already counted by `reserveAttempt`; this only kills the challenge when the limit is reached.
  async registerFailure(challengeToken: string): Promise<void> {
    await this.redis.eval(REGISTER_FAILURE_SCRIPT, 1, this.keyOf(challengeToken), MFA_CHALLENGE_MAX_ATTEMPTS);
  }

  // DEL answers how many keys it removed: of two simultaneous uses only one gets 1.
  async consume(challengeToken: string): Promise<boolean> {
    return (await this.redis.del(this.keyOf(challengeToken))) === 1;
  }

  private keyOf(challengeToken: string): string {
    return `${MFA_CHALLENGE_PREFIX}${createHash('sha256').update(challengeToken).digest('hex')}`;
  }
}
