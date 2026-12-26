// libraries
import { Inject, Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import Redis from 'ioredis';

// constants
import { REDIS_CLIENT } from '../../common/constants/global/redis.constants';
import {
  RECOVERY_TICKET_BYTES,
  RECOVERY_TICKET_MAX_ATTEMPTS,
  RECOVERY_TICKET_PREFIX,
} from '../../common/constants/global/recovery.constants';
import * as CONSTANTS_CODE_SMS from '../../repositories/code-sms/constants/code-sms.constants.json';

// Reserves one attempt BEFORE the code is checked, in one atomic step, so parallel requests holding one ticket can never
// evaluate more codes than the limit. Answers 1 when the attempt is granted, 0 when the ticket is gone or used up.
const RESERVE_ATTEMPT_SCRIPT = `
if redis.call('EXISTS', KEYS[1]) == 0 then return 0 end
local attempts = redis.call('HINCRBY', KEYS[1], 'attempts', 1)
if attempts > tonumber(ARGV[1]) then return 0 end
return 1
`;

// After a wrong code: deletes the ticket once every attempt is spent. Never creates a key that expired.
const REGISTER_FAILURE_SCRIPT = `
if redis.call('EXISTS', KEYS[1]) == 0 then return 0 end
local attempts = redis.call('HINCRBY', KEYS[1], 'attempts', 0)
if attempts >= tonumber(ARGV[1]) then redis.call('DEL', KEYS[1]) end
return attempts
`;

const TICKET_TTL_SECONDS = CONSTANTS_CODE_SMS.CODE_TTL_MINUTES * 60;

/**
 * The ticket validate-email hands back and verification-code asks for. It replaces the user id in base64 that used to
 * travel there: it is random and opaque, so it neither tells whether the email exists nor leaks an account id. Only its
 * SHA-256 lives in Redis. It lives as long as the emailed code, works once and dies at the fifth wrong code. An unknown
 * or disabled email gets a `decoy()` that looks the same and points to nothing. Redis errors propagate: fail closed.
 */
@Injectable()
export class RecoveryTicketService {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async issue(userId: number): Promise<string> {
    const ticket = this.newToken();
    const key = this.keyOf(ticket);
    await this.redis
      .multi()
      .hset(key, { userId: String(userId), attempts: '0' })
      .expire(key, TICKET_TTL_SECONDS)
      .exec();
    return ticket;
  }

  // Same shape as a real ticket, stored nowhere: asking to verify a code with it answers like a wrong code.
  decoy(): string {
    return this.newToken();
  }

  // Reserves an attempt and answers the user it belongs to, or null when the ticket is unknown, expired or used up.
  async startAttempt(ticket: string): Promise<number | null> {
    const key = this.keyOf(ticket);
    const granted = await this.redis.eval(RESERVE_ATTEMPT_SCRIPT, 1, key, RECOVERY_TICKET_MAX_ATTEMPTS);
    if (granted !== 1) return null;
    const stored = await this.redis.hgetall(key);
    return stored.userId ? Number(stored.userId) : null;
  }

  async registerFailure(ticket: string): Promise<void> {
    await this.redis.eval(REGISTER_FAILURE_SCRIPT, 1, this.keyOf(ticket), RECOVERY_TICKET_MAX_ATTEMPTS);
  }

  // DEL answers how many keys it removed: of two simultaneous uses only one gets 1.
  async consume(ticket: string): Promise<boolean> {
    return (await this.redis.del(this.keyOf(ticket))) === 1;
  }

  private newToken(): string {
    return randomBytes(RECOVERY_TICKET_BYTES).toString('base64url');
  }

  private keyOf(ticket: string): string {
    return `${RECOVERY_TICKET_PREFIX}${createHash('sha256').update(ticket).digest('hex')}`;
  }
}
