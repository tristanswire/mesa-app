import { assert, assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import {
  DAILY_LIMIT_MESSAGE,
  evaluateRateLimit,
  MINUTE_LIMIT_MESSAGE,
  RATE_LIMITS,
  USAGE_RETENTION_MS,
  usageCleanupQuery,
  usageRetentionCutoff,
  windowStarts,
} from '../rateLimit.ts';

const quiet = { deviceDay: 0, deviceMinute: 0, ipDay: 0 };

Deno.test('limits are 20/device/day, 5/device/minute, 60/IP/day', () => {
  assertEquals(RATE_LIMITS, { devicePerDay: 20, devicePerMinute: 5, ipPerDay: 60 });
});

Deno.test('a fresh device is allowed', () => {
  assertEquals(evaluateRateLimit(quiet), { allowed: true });
});

Deno.test('the 20th import of the day is allowed, the 21st is not', () => {
  // Counts exclude the request being decided: 19 prior → this is the 20th.
  assert(evaluateRateLimit({ ...quiet, deviceDay: 19 }).allowed);
  const refused = evaluateRateLimit({ ...quiet, deviceDay: 20 });
  assertEquals(refused.allowed, false);
  if (!refused.allowed) {
    assertEquals(refused.reason, 'device_day');
    assertEquals(refused.message, DAILY_LIMIT_MESSAGE);
    assertEquals(refused.message, "You've hit today's import limit. Try again tomorrow.");
  }
});

Deno.test('the 5th import in a minute is allowed, the 6th is not', () => {
  assert(evaluateRateLimit({ ...quiet, deviceDay: 4, deviceMinute: 4 }).allowed);
  const refused = evaluateRateLimit({ ...quiet, deviceDay: 5, deviceMinute: 5 });
  assertEquals(refused.allowed, false);
  if (!refused.allowed) {
    assertEquals(refused.reason, 'device_minute');
    assertEquals(refused.message, MINUTE_LIMIT_MESSAGE);
    assertEquals(refused.retryAfterSeconds, 60);
  }
});

Deno.test('the 60th import from an IP is allowed, the 61st is not, across devices', () => {
  assert(evaluateRateLimit({ ...quiet, ipDay: 59 }).allowed);
  const refused = evaluateRateLimit({ ...quiet, ipDay: 60 });
  assertEquals(refused.allowed, false);
  if (!refused.allowed) assertEquals(refused.reason, 'ip_day');
});

Deno.test('an unknown IP skips only the IP limit', () => {
  assert(evaluateRateLimit({ deviceDay: 0, deviceMinute: 0, ipDay: null }).allowed);
  assertEquals(evaluateRateLimit({ deviceDay: 20, deviceMinute: 0, ipDay: null }).allowed, false);
});

Deno.test('when a daily and the minute limit are both hit, the daily one is reported', () => {
  const refused = evaluateRateLimit({ deviceDay: 20, deviceMinute: 5, ipDay: 0 });
  assertEquals(refused.allowed, false);
  if (!refused.allowed) assertEquals(refused.reason, 'device_day');
});

Deno.test('custom limits are honored', () => {
  const limits = { devicePerDay: 2, devicePerMinute: 1, ipPerDay: 3 };
  assert(evaluateRateLimit(quiet, limits).allowed);
  assertEquals(evaluateRateLimit({ ...quiet, deviceMinute: 1 }, limits).allowed, false);
  assertEquals(evaluateRateLimit({ ...quiet, ipDay: 3 }, limits).allowed, false);
});

Deno.test('windows are the trailing 60 seconds and 24 hours', () => {
  const now = new Date('2026-11-30T12:00:00.000Z');
  assertEquals(windowStarts(now), {
    minute: '2026-11-30T11:59:00.000Z',
    day: '2026-11-29T12:00:00.000Z',
  });
});

// ── Retention ─────────────────────────────────────────────────────────────────

Deno.test('usage rows are kept for 2 days', () => {
  assertEquals(USAGE_RETENTION_MS, 2 * 24 * 60 * 60 * 1000);
});

Deno.test('the cleanup deletes rows created before now minus 2 days', () => {
  const now = new Date('2026-12-09T12:00:00.000Z');
  assertEquals(usageRetentionCutoff(now), '2026-12-07T12:00:00.000Z');
  assertEquals(usageCleanupQuery(now), {
    table: 'import_usage',
    column: 'created_at',
    op: 'lt',
    value: '2026-12-07T12:00:00.000Z',
  });
});

Deno.test('the cleanup never removes a row the 24-hour limit still counts', () => {
  const now = new Date('2026-12-09T12:00:00.000Z');
  const cutoff = new Date(usageCleanupQuery(now).value).getTime();
  const dayWindowStart = new Date(windowStarts(now).day).getTime();
  assert(cutoff < dayWindowStart);
});
