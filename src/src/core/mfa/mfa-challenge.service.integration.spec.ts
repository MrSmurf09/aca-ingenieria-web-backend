// libraries
import Redis from 'ioredis';

// testing
import { getTestRedisUrl } from '../../testing/test-redis';

// services
import { MfaChallengeService } from './mfa-challenge.service';

// constant
import {
  MFA_CHALLENGE_MAX_ATTEMPTS,
  MFA_CHALLENGE_PREFIX,
  MFA_CHALLENGE_TTL_SECONDS,
} from '../../common/constants/global/mfa.constants';

describe('MfaChallengeService (integration, Redis index 15)', () => {
  let redis: Redis;
  let service: MfaChallengeService;

  const keys = () => redis.keys(`${MFA_CHALLENGE_PREFIX}*`);

  beforeAll(() => {
    redis = new Redis(getTestRedisUrl());
  });

  afterAll(async () => {
    await redis.quit();
  });

  beforeEach(async () => {
    service = new MfaChallengeService(redis);
    const stale = await keys();
    if (stale.length > 0) await redis.del(...stale);
  });

  it('issues an opaque token that lives 300 seconds and remembers the account and the first factor (AC3)', async () => {
    const issued = await service.issue(7, 'otp');

    expect(issued.expiresInSeconds).toBe(MFA_CHALLENGE_TTL_SECONDS);
    expect(issued.challengeToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(issued.challengeToken.split('.')).toHaveLength(1);
    expect(await service.find(issued.challengeToken)).toEqual({ userId: 7, method: 'otp' });
    const [key] = await keys();
    const ttl = await redis.ttl(key);
    expect(ttl).toBeGreaterThan(MFA_CHALLENGE_TTL_SECONDS - 5);
    expect(ttl).toBeLessThanOrEqual(MFA_CHALLENGE_TTL_SECONDS);
  });

  it('never stores the raw token: neither in a key nor in a value', async () => {
    const { challengeToken } = await service.issue(7, 'pwd');

    for (const key of await keys()) {
      expect(key).not.toContain(challengeToken);
      expect(JSON.stringify(await redis.hgetall(key))).not.toContain(challengeToken);
    }
    expect(await keys()).toHaveLength(1);
  });

  it('does not know a token it never issued', async () => {
    expect(await service.find('x'.repeat(43))).toBeNull();
  });

  it('expires', async () => {
    const { challengeToken } = await service.issue(7, 'pwd');
    const [key] = await keys();

    await redis.pexpire(key, 1);
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(await service.find(challengeToken)).toBeNull();
    expect(await service.consume(challengeToken)).toBe(false);
  });

  it('is single use: the second consume fails and the challenge is gone', async () => {
    const { challengeToken } = await service.issue(7, 'pwd');

    expect(await service.consume(challengeToken)).toBe(true);
    expect(await service.consume(challengeToken)).toBe(false);
    expect(await service.find(challengeToken)).toBeNull();
  });

  it('of two simultaneous consumes only one wins', async () => {
    const { challengeToken } = await service.issue(7, 'pwd');

    const results = await Promise.all([service.consume(challengeToken), service.consume(challengeToken)]);

    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it('survives wrong codes up to the limit and dies with the last one', async () => {
    const { challengeToken } = await service.issue(7, 'pwd');

    for (let attempt = 1; attempt < MFA_CHALLENGE_MAX_ATTEMPTS; attempt++) {
      expect(await service.reserveAttempt(challengeToken)).toBe(true);
      await service.registerFailure(challengeToken);
      expect(await service.find(challengeToken)).not.toBeNull();
    }
    expect(await service.reserveAttempt(challengeToken)).toBe(true);
    await service.registerFailure(challengeToken);

    expect(await service.find(challengeToken)).toBeNull();
    expect(await keys()).toHaveLength(0);
  });

  it('keeps the attempts of one challenge apart from another', async () => {
    const first = await service.issue(7, 'pwd');
    const second = await service.issue(8, 'pwd');

    for (let attempt = 0; attempt < MFA_CHALLENGE_MAX_ATTEMPTS; attempt++) {
      await service.reserveAttempt(first.challengeToken);
      await service.registerFailure(first.challengeToken);
    }

    expect(await service.find(first.challengeToken)).toBeNull();
    expect(await service.find(second.challengeToken)).toEqual({ userId: 8, method: 'pwd' });
  });

  it('ignores a failure reported for a challenge that no longer exists (no key is created)', async () => {
    expect(await service.reserveAttempt('y'.repeat(43))).toBe(false);
    await service.registerFailure('y'.repeat(43));

    expect(await keys()).toHaveLength(0);
  });

  it('hands out exactly the allowed attempts when asked in parallel, and refuses the rest', async () => {
    const { challengeToken } = await service.issue(7, 'pwd');

    const results = await Promise.all(
      Array.from({ length: MFA_CHALLENGE_MAX_ATTEMPTS * 4 }, () => service.reserveAttempt(challengeToken))
    );

    expect(results.filter(Boolean)).toHaveLength(MFA_CHALLENGE_MAX_ATTEMPTS);
  });

  it('lets the fifth reserved attempt succeed: the challenge dies only when that attempt fails', async () => {
    const { challengeToken } = await service.issue(7, 'pwd');
    for (let attempt = 0; attempt < MFA_CHALLENGE_MAX_ATTEMPTS; attempt++) {
      expect(await service.reserveAttempt(challengeToken)).toBe(true);
    }

    expect(await service.consume(challengeToken)).toBe(true);
  });

  it('gives every challenge a different token', async () => {
    const first = await service.issue(7, 'pwd');
    const second = await service.issue(7, 'pwd');

    expect(first.challengeToken).not.toBe(second.challengeToken);
  });
});
