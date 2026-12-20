// testing
import { getTestRedisUrl } from './test-redis';

describe('getTestRedisUrl', () => {
  const original = process.env.TEST_REDIS_URL;
  afterEach(() => {
    if (original === undefined) delete process.env.TEST_REDIS_URL;
    else process.env.TEST_REDIS_URL = original;
  });

  it('defaults to the Redis of compose.local.yaml on the test database index', () => {
    delete process.env.TEST_REDIS_URL;
    expect(getTestRedisUrl()).toBe('redis://localhost:6317/15');
  });

  it.each(['redis://localhost:6317/0', 'redis://localhost:6317', 'redis://localhost:6317/3'])(
    'refuses %s: only the test index may be flushed',
    (url) => {
      process.env.TEST_REDIS_URL = url;
      expect(() => getTestRedisUrl()).toThrow(/database index 15/);
    }
  );
});
