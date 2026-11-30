import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2';
import { type UsageCounts, windowStarts } from './rateLimit.ts';

/**
 * import_usage reads and writes. Service role only: the table has RLS on and
 * no policies, so anon/authenticated clients can neither read nor write it.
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

async function countSince(column: 'device_id' | 'ip', value: string, since: string): Promise<number> {
  const { count, error } = await admin()
    .from(TABLE)
    .select('*', { count: 'exact', head: true })
    .eq(column, value)
    .gte('created_at', since);
  if (error) throw new Error(`import_usage count failed: ${error.message}`);
  return count ?? 0;
}

export async function getUsageCounts(deviceId: string, ip: string | null, now = new Date()): Promise<UsageCounts> {
  const { minute, day } = windowStarts(now);
  const [deviceDay, deviceMinute, ipDay] = await Promise.all([
    countSince('device_id', deviceId, day),
    countSince('device_id', deviceId, minute),
    ip === null ? Promise.resolve(null) : countSince('ip', ip, day),
  ]);
  return { deviceDay, deviceMinute, ipDay };
}

export async function recordUsage(deviceId: string, ip: string | null): Promise<void> {
  const { error } = await admin().from(TABLE).insert({ device_id: deviceId, ip });
  if (error) throw new Error(`import_usage insert failed: ${error.message}`);
}
