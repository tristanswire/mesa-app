/**
 * The only way this function writes to its logs.
 *
 * Privacy rule: Edge Function logs never hold user content or identifiers. No
 * request body, typed text, image bytes, full URL, device id or IP address,
 * and never the model's reply. Events are fixed labels; fields are numbers,
 * booleans or short strings, and every string (the event label included) is
 * cleaned on the way out:
 *
 *   - a URL becomes its host ("https://site.example/p?q=1" → "site.example"),
 *   - an email address becomes "[email]",
 *   - an IPv4 or IPv6 address becomes "[ip]",
 *   - a UUID (the device id, a recipe id) becomes "[id]",
 *   - quoted text becomes "[quoted]" (V8 quotes a snippet of the input in
 *     JSON.parse errors, and the API quotes request content in its errors),
 *   - anything still longer than MAX_FIELD_CHARS becomes "[N chars]".
 *
 * Callers should still pass only what they mean to log (a host, a count, an
 * error's class); the cleaning is the backstop, not the plan.
 */

export const MAX_FIELD_CHARS = 120;

export type LogValue = string | number | boolean | null | undefined;
export type LogFields = Record<string, LogValue>;

const PREFIX = '[import-recipe]';

const URL_RE = /\b[a-z][a-z0-9+.-]*:\/\/[^\s"'<>()]+/gi;
// A bare host with a path, query or fragment ("site.example/recipes/123",
// "site.example?q=1"), which a URL without its scheme would otherwise leave
// behind in full.
const HOST_PATH_RE = /\b((?:[a-z0-9-]+\.)+[a-z]{2,})(?::\d+)?[/?#][^\s"'<>()]*/gi;
const EMAIL_RE = /\b[^\s@"'<>()]+@(?:[a-z0-9-]+\.)+[a-z]{2,}\b/gi;
const UUID_RE = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const IPV4_RE = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;
// Loose on purpose: anything shaped like hex groups joined by two or more
// colons. A false positive only costs a log line some detail.
const IPV6_RE = /(?:^|(?<=[\s=(\[,]))(?:[0-9a-f]{0,4}:){2,7}[0-9a-f]{0,4}(?:%\w+)?(?=$|[\s),\],])/gi;
// Single quotes only when they aren't apostrophes inside a word ("can't").
const QUOTED_RE = /"[^"]*"|(?<![a-z])'[^']*'(?![a-z])|`[^`]*`/gi;

/** The host of a URL, lowercased; null when it doesn't parse. */
export function hostOf(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.toLowerCase() || null;
  } catch {
    return null;
  }
}

/** Strips URLs, IPs, ids, quoted text and length from one string. */
export function cleanLogText(value: string): string {
  const cleaned = value
    .replace(URL_RE, (url) => hostOf(url) ?? '[url]')
    .replace(EMAIL_RE, '[email]')
    .replace(HOST_PATH_RE, '$1')
    .replace(UUID_RE, '[id]')
    .replace(IPV4_RE, '[ip]')
    .replace(IPV6_RE, '[ip]')
    .replace(QUOTED_RE, '[quoted]')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length > MAX_FIELD_CHARS ? `[${cleaned.length} chars]` : cleaned;
}

function formatValue(value: LogValue): string {
  if (value === null || value === undefined) return 'none';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NaN';
  if (typeof value === 'boolean') return String(value);
  return cleanLogText(value);
}

/** One log line: `[import-recipe] event key=value key=value`. Exported for tests. */
export function formatLogLine(event: string, fields: LogFields = {}): string {
  const parts = [PREFIX, cleanLogText(event)];
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    const safeKey = key.replace(/[^a-z0-9_]/gi, '');
    if (safeKey) parts.push(`${safeKey}=${formatValue(value)}`);
  }
  return parts.join(' ');
}

/**
 * An error as log fields: its class, and its message cleaned like any other
 * string. Never the error object itself, whose message or cause can carry a
 * URL, a request snippet or a stack full of context.
 */
export function errorFields(e: unknown): LogFields {
  if (e instanceof Error) return { error: e.name, detail: e.message };
  return { error: typeof e };
}

export const log = {
  info(event: string, fields?: LogFields): void {
    console.log(formatLogLine(event, fields));
  },
  warn(event: string, fields?: LogFields): void {
    console.warn(formatLogLine(event, fields));
  },
  error(event: string, fields?: LogFields): void {
    console.error(formatLogLine(event, fields));
  },
};
