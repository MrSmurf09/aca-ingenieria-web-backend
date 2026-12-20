// libraries
import { Test } from '@nestjs/testing';
import Redis from 'ioredis';

// modules
import { RedisModule } from './redis.module';

// constants
import { REDIS_CLIENT } from '../constants/global/redis.constants';

describe('RedisModule', () => {
  const originalUrl = process.env.REDIS_URL;
  afterEach(() => {
    process.env.REDIS_URL = originalUrl;
  });

  it('provides a client connected to REDIS_URL and closes it with the module', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [RedisModule] }).compile();
    await moduleRef.init();
    const client = moduleRef.get<Redis>(REDIS_CLIENT);

    expect(await client.ping()).toBe('PONG');

    await moduleRef.close();
    // QUIT resolves on the server's reply; the socket reports `end` a moment later.
    await expect.poll(() => client.status).toBe('end');
  });

  it('fails at startup when REDIS_URL is missing, without echoing any value', async () => {
    process.env.REDIS_URL = '';

    await expect(Test.createTestingModule({ imports: [RedisModule] }).compile()).rejects.toThrow(
      'Environment variable REDIS_URL is required'
    );
  });
});
