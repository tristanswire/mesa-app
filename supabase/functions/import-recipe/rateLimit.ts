/**
 * Import rate limiting — the pure half. The counts come from the
 * import_usage table (see usage.ts); this file decides what they mean, so the
 * policy is testable without a database.
 *
 * Counts are of requests already accepted, i.e. they exclude the request being
 * decided. A limit of 20 therefore admits the 20th request and refuses the 21st.
 *
 * The device id is a client-chosen header and can be rotated freely; the
 * per-IP limit is what bounds a determined caller.
 */

export const RATE_LIMITS = {
  devicePerDay: 20,
  devicePerMinute: 5,
  ipPerDay: 60,
} as const;

export type RateLimits = { devicePerDay: number; devicePerMinute: number; ipPerDay: number };

export type UsageCounts = {
  deviceDay: number;
  deviceMinute: number;
  /** Null when the caller's IP is unknown — the IP limit is then skipped. */
  ipDay: number | null;
};

export type RateLimitDecision =
  | { allowed: true }
  | { allowed: false; reason: 'device_minute' | 'device_day' | 'ip_day'; message: string; retryAfterSeconds: number };

export const DAILY_LIMIT_MESSAGE = "You've hit today's import limit. Try again tomorrow.";
export const MINUTE_LIMIT_MESSAGE = "You're importing very quickly. Wait a minute and try again.";

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** Start of each rolling window, as ISO strings for the created_at >= filter. */
export function windowStarts(now: Date): { minute: string; day: string } {
  return {
    minute: new Date(now.getTime() - MINUTE_MS).toISOString(),
    day: new Date(now.getTime() - DAY_MS).toISOString(),
  };
}

/**
 * How long import_usage rows are kept. Two days: comfortably longer than the
 * 24-hour window the limits count over, and no longer than that needs.
 */
export const USAGE_RETENTION_MS = 2 * DAY_MS;

/** Rows created before this instant are deleted by the prune after each insert. */
export function usageRetentionCutoff(now: Date): string {
  return new Date(now.getTime() - USAGE_RETENTION_MS).toISOString();
}

/**
 * The prune as data: delete from import_usage where created_at < cutoff.
 * usage.ts runs exactly this, so the tests pin the query without a database.
 */
export function usageCleanupQuery(now: Date): { table: 'import_usage'; column: 'created_at'; op: 'lt'; value: string } {
  return { table: 'import_usage', column: 'created_at', op: 'lt', value: usageRetentionCutoff(now) };
}

export function evaluateRateLimit(
  counts: UsageCounts,
  limits: RateLimits = RATE_LIMITS,
): RateLimitDecision {
  // Daily limits first: when both are hit, "tomorrow" is the honest answer.
  if (counts.deviceDay >= limits.devicePerDay) {
    return { allowed: false, reason: 'device_day', message: DAILY_LIMIT_MESSAGE, retryAfterSeconds: 3600 };
  }
  if (counts.ipDay !== null && counts.ipDay >= limits.ipPerDay) {
    return { allowed: false, reason: 'ip_day', message: DAILY_LIMIT_MESSAGE, retryAfterSeconds: 3600 };
  }
  if (counts.deviceMinute >= limits.devicePerMinute) {
    return { allowed: false, reason: 'device_minute', message: MINUTE_LIMIT_MESSAGE, retryAfterSeconds: 60 };
  }
  return { allowed: true };
}
