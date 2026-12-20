// DI token of the shared ioredis client (see common/redis/redis.module.ts).
export const REDIS_CLIENT = 'REDIS_CLIENT';

// Environment variable holding the connection URL. A secret: never log it.
export const REDIS_URL_ENV = 'REDIS_URL';
