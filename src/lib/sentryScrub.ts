// What leaves the phone in a Sentry event. Pure (no Sentry, no React Native
// imports) so the rules can be unit-tested under Deno; src/monitoring/sentry.ts
// wires these into `beforeSend`, `beforeSendTransaction` and `beforeBreadcrumb`.
//
// Mesa's privacy promise is that recipes stay on the phone. A crash report
// should say where the app broke, never what was in the recipe being read, so
// the policy is deny by default: request bodies go, breadcrumb data is kept
// only from a short allowlist, and any URL in text is replaced.

const URL_PATTERN = /\b[a-z][a-z0-9+.-]*:\/\/[^\s"'<>)\]]+|\bwww\.[^\s"'<>)\]]+/gi;

/** Every URL (http, https, mesa://, anything with a scheme, or bare www.) becomes "[url]". */
export function redactUrls(text: string): string {
  return text.replace(URL_PATTERN, '[url]');
}

/**
 * The only breadcrumb `data` keys that survive. All are scalars describing how
 * something went (HTTP status and verb, the logger name), never what it carried.
 * Everything else (url, request/response bodies, console `arguments`, route
 * params) is dropped.
 */
const BREADCRUMB_DATA_ALLOWLIST: ReadonlySet<string> = new Set(['status_code', 'method', 'logger']);

type Bag = Record<string, unknown>;

// Structural types, deliberately without index signatures: Sentry's own
// Breadcrumb / Event / SpanJSON are interfaces, and an interface is only
// assignable to a type like this one when it has no index signature.
export type ScrubbableBreadcrumb = {
  message?: string;
  data?: Bag;
};

/** A copy of the breadcrumb with its message de-URLed and its data cut down to the allowlist. */
export function scrubBreadcrumb<T extends ScrubbableBreadcrumb>(crumb: T): T {
  const out: ScrubbableBreadcrumb = { ...crumb };
  if (typeof out.message === 'string') out.message = redactUrls(out.message);
  if (out.data && typeof out.data === 'object') {
    const kept: Bag = {};
    for (const [key, value] of Object.entries(out.data)) {
      if (BREADCRUMB_DATA_ALLOWLIST.has(key) && (typeof value === 'string' || typeof value === 'number')) {
        kept[key] = typeof value === 'string' ? redactUrls(value) : value;
      }
    }
    if (Object.keys(kept).length > 0) out.data = kept;
    else delete out.data;
  }
  return out as T;
}

export type ScrubbableEvent = {
  message?: string;
  request?: unknown;
  user?: unknown;
  extra?: unknown;
  breadcrumbs?: ScrubbableBreadcrumb[];
  exception?: { values?: { value?: string }[] };
  spans?: ScrubbableSpan[];
};

export type ScrubbableSpan = {
  description?: string;
  data?: Bag;
};

/** Span data keys that can carry a URL, a query string or a payload. */
const SPAN_DATA_BLOCKLIST = /url|query|fragment|body|path|header|cookie/i;

function scrubSpan<T extends ScrubbableSpan>(span: T): T {
  const out: ScrubbableSpan = { ...span };
  if (typeof out.description === 'string') out.description = redactUrls(out.description);
  if (out.data && typeof out.data === 'object') {
    const kept: Bag = {};
    for (const [key, value] of Object.entries(out.data)) {
      if (SPAN_DATA_BLOCKLIST.test(key)) continue;
      kept[key] = typeof value === 'string' ? redactUrls(value) : value;
    }
    out.data = kept;
  }
  return out as T;
}

/**
 * Remove recipe content and identity from an error or transaction event:
 * - the whole `request` (body, cookies, headers, query string, URL),
 * - `user` (no id, no IP) and `extra` (free-form, so unaudited),
 * - URLs in the message and in exception text,
 * - breadcrumbs, via scrubBreadcrumb,
 * - span descriptions and URL-like span data (for transactions).
 *
 * Always returns the event: a crash is still worth reporting once cleaned.
 */
export function scrubEvent<T extends ScrubbableEvent>(event: T): T {
  const out: ScrubbableEvent = { ...event };
  out.request = undefined;
  out.user = undefined;
  out.extra = undefined;
  if (typeof out.message === 'string') out.message = redactUrls(out.message);
  if (out.exception?.values) {
    out.exception = {
      ...out.exception,
      values: out.exception.values.map((v) =>
        typeof v.value === 'string' ? { ...v, value: redactUrls(v.value) } : v,
      ),
    };
  }
  if (Array.isArray(out.breadcrumbs)) out.breadcrumbs = out.breadcrumbs.map(scrubBreadcrumb);
  if (Array.isArray(out.spans)) out.spans = out.spans.map(scrubSpan);
  return out as T;
}

/**
 * Sentry release and dist for a build, in the exact form Sentry's own Xcode
 * build script uploads source maps under (`bundle-id@version+build`, dist =
 * build number). They have to match or symbolication silently finds nothing.
 */
export function formatRelease(parts: {
  bundleIdentifier: string;
  version: string;
  buildNumber: string;
}): { release: string; dist: string } {
  return {
    release: `${parts.bundleIdentifier}@${parts.version}+${parts.buildNumber}`,
    dist: parts.buildNumber,
  };
}
