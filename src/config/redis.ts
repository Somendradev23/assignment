import IORedis, { Redis, RedisOptions } from 'ioredis';
import { env } from './env';

/**
 * Connection options for BullMQ. `maxRetriesPerRequest: null` is required by
 * BullMQ for blocking commands. Passing an options object (rather than a shared
 * IORedis instance) lets each Queue/Worker own and close its own connection,
 * which keeps process/test shutdown clean.
 */
export const redisConnectionOptions: RedisOptions = {
  host: env.redis.host,
  port: env.redis.port,
  password: env.redis.password,
  maxRetriesPerRequest: null,
  enableReadyCheck: true,
};

export function createRedisConnection(): Redis {
  return new IORedis(redisConnectionOptions);
}
