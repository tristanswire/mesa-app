import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2';
import { usageCleanupQuery, type UsageCounts, windowStarts } from './rateLimit.ts';
import { errorFields, log } from './log.ts';

/**
 * import_usage reads and writes. Service role only: the table has RLS on and
 * no policies, so anon/authenticated clients can neither read nor write it.
 *
 * A row is (device_id, ip_hash, created_at): the app's random install id, a
 * keyed hash of the caller's IP (never the IP itself, see ipHash.ts), and the
 * time. Rows older than USAGE_RETENTION_MS are deleted after every insert.
 */

const TABLE = 'import_usage';

let client: SupabaseClient | null = null;
function admin(): SupabaseClient {
  client ??= createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false } },
  );
  return client;
}

async function countSince(column: 'device_id' | 'ip_hash', value: string, since: string): Promise<number> {
  const { count, error } = await admin()
    .from(TABLE)
    .select('*', { count: 'exact', head: true })
    .eq(column, value)
    .gte('created_at', since);
  if (error) throw new Error(`import_usage count failed: ${error.message}`);
  return count ?? 0;
}

export async function getUsageCounts(
  deviceId: string,
  ipHash: string | null,
  now = new Date(),
): Promise<UsageCounts> {
  const { minute, day } = windowStarts(now);
  const [deviceDay, deviceMinute, ipDay] = await Promise.all([
    countSince('device_id', deviceId, day),
    countSince('device_id', deviceId, minute),
    ipHash === null ? Promise.resolve(null) : countSince('ip_hash', ipHash, day),
  ]);
  return { deviceDay, deviceMinute, ipDay };
}

/**
 * Records one accepted import, then prunes old rows. The prune isn't awaited,
 * so it adds nothing to the import's latency; it is handed to the runtime's
 * waitUntil where there is one, so a fast response can't cut it short.
 */
export async function recordUsage(deviceId: string, ipHash: string | null): Promise<void> {
  const { error } = await admin().from(TABLE).insert({ device_id: deviceId, ip_hash: ipHash });
  if (error) throw new Error(`import_usage insert failed: ${error.message}`);

  const prune = pruneOldUsage();
  const runtime = (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime;
  runtime?.waitUntil?.(prune);
}

/**
 * Deletes every row older than the retention window (2 days). One indexed
 * range delete on created_at, run after each insert; usually it removes a
 * handful of rows or none. Never throws: a failed prune is retried by the next
 * import's prune, and must not fail this one.
 */
export async function pruneOldUsage(now = new Date()): Promise<void> {
  try {
    const q = usageCleanupQuery(now);
    const { error } = await admin().from(q.table).delete().lt(q.column, q.value);
    if (error) log.warn('usage prune failed', { detail: error.message });
  } catch (e) {
    log.warn('usage prune failed', errorFields(e));
  }
}
