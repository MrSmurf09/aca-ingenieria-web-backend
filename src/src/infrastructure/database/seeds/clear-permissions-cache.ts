// libraries
import Redis from 'ioredis';

// constants
import { PERMISSIONS_CACHE_KEY_PREFIX } from '../../../common/constants/global/permissions-cache.constants';
import { REDIS_URL_ENV } from '../../../common/constants/global/redis.constants';

// The seeders change roles and the catalog straight in the database, behind the application's back, so any cached
// permission from a previous run is stale. Best effort: with no REDIS_URL or an unreachable Redis the entries simply
// expire (PERMISSIONS_CACHE_TTL_SECONDS) and the seed still counts as done.
export async function clearPermissionsCache(): Promise<void> {
  const url = process.env[REDIS_URL_ENV];
  if (!url) return;

  const client = new Redis(url, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    connectTimeout: 2000,
    retryStrategy: () => null,
  });
  client.on('error', () => undefined);
  try {
    await client.connect();
    const keys = await client.keys(`${PERMISSIONS_CACHE_KEY_PREFIX}*`);
    if (keys.length > 0) await client.del(...keys);
    console.log(`[seed] Permissions cache cleared (${keys.length} entries).`);
  } catch {
    console.log('[seed] Could not reach Redis to clear the permissions cache; entries expire on their own.');
  } finally {
    client.disconnect();
  }
}
