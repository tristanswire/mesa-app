// What leaves the phone in a Sentry event. Pure (no Sentry, no React Native
// imports) so the rules can be unit-tested under Deno; src/monitoring/sentry.ts
// wires these into `beforeSend`, `beforeSendTransaction` and `beforeBreadcrumb`.
//
// Mesa's privacy promise is that recipes stay on the phone. A crash report
// should say where the app broke, never what was in the recipe being read, so
// the policy is deny by default: request bodies, user and extra go, breadcrumbs
// keep only what each kind needs to be useful (component names, route names,
// HTTP verb, host and status), any URL in text is replaced, and any text that
// carries SQL or drizzle parameters is replaced.

const URL_PATTERN = /\b[a-z][a-z0-9+.-]*:\/\/[^\s"'<>)\]]+|\bwww\.[^\s"'<>)\]]+/gi;

/** Every URL (http, https, mesa://, anything with a scheme, or bare www.) becomes "[url]". */
export function redactUrls(text: string): string {
  return text.replace(URL_PATTERN, '[url]');
}

/**
 * Text that looks like a database error. Drizzle's "Failed query: <sql>
 * params: <values>" embeds the statement and its parameters, and those
 * parameters are recipe titles, notes and ingredients.
 */
const SQL_PATTERN = /failed query|params:|\b(?:select|insert|update|delete) /i;

/** True when the text carries SQL or drizzle query parameters. */
export function containsSql(text: string): boolean {
  return SQL_PATTERN.test(text);
}

/**
 * The only breadcrumb `data` keys that survive on breadcrumbs that are not
 * touch, navigation or HTTP. All are scalars describing how something went,
 * never what it carried.
 */
const BREADCRUMB_DATA_ALLOWLIST: ReadonlySet<string> = new Set(['status_code', 'method', 'logger']);

/** HTTP breadcrumbs: JS fetch and XMLHttpRequest, and the native SDK's `http`. */
const HTTP_CATEGORIES: ReadonlySet<string> = new Set(['fetch', 'xhr', 'http']);

type Bag = Record<string, unknown>;

// Structural types, deliberately without index signatures: Sentry's own
// Breadcrumb / Event / SpanJSON are interfaces, and an interface is only
// assignable to a type like this one when it has no index signature.
export type ScrubbableBreadcrumb = {
  category?: string;
  message?: string;
  data?: Bag;
};

/** The host of a URL ("abc.supabase.co"), without scheme, credentials, port, path or query. */
export function urlHost(url: string): string | undefined {
  const match = /^[a-z][a-z0-9+.-]*:\/\/(?:[^@/?#]*@)?([^/?#:]+)/i.exec(url);
  return match ? match[1].toLowerCase() : undefined;
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

/**
 * Touch and UI breadcrumbs keep the component names on their touch path and
 * nothing else. Sentry's touch breadcrumb puts a label in its message and in
 * each path entry, and Home's doors label themselves with recipe titles
 * ("Cook again, Pancakes"), so the message is rebuilt from the component name.
 */
function scrubTouch(out: ScrubbableBreadcrumb): void {
  const path = out.data?.path;
  const names = Array.isArray(path)
    ? path
        .map((entry) => (entry && typeof entry === 'object' ? (entry as Bag).name : undefined))
        .filter(nonEmptyString)
        .map(redactUrls)
    : [];
  if (names.length > 0) {
    out.message = `Touch event within element: ${names[0]}`;
    out.data = { path: names.map((name) => ({ name })) };
  } else {
    delete out.message;
    delete out.data;
  }
}

/** Navigation breadcrumbs keep the route names they moved between; params and everything else go. */
function scrubNavigation(out: ScrubbableBreadcrumb): void {
  const kept: Bag = {};
  const from = out.data?.from;
  const to = out.data?.to;
  if (nonEmptyString(from)) kept.from = redactUrls(from);
  if (nonEmptyString(to)) kept.to = redactUrls(to);
  if (Object.keys(kept).length > 0) out.data = kept;
  else delete out.data;
  if (nonEmptyString(kept.to)) out.message = `Navigation to ${kept.to}`;
  else delete out.message;
}

/** HTTP breadcrumbs keep the method, the host and the status. Query strings, paths and bodies go. */
function scrubHttp(out: ScrubbableBreadcrumb): void {
  const kept: Bag = {};
  const method = out.data?.method;
  const status = out.data?.status_code;
  const url = out.data?.url;
  if (nonEmptyString(method)) kept.method = method;
  if (typeof status === 'number') kept.status_code = status;
  const host = nonEmptyString(url) ? urlHost(url) : undefined;
  if (host) kept.host = host;
  if (Object.keys(kept).length > 0) out.data = kept;
  else delete out.data;
  if (typeof out.message === 'string') out.message = redactUrls(out.message);
}

/** Any other breadcrumb: data cut down to the allowlist. */
function scrubOther(out: ScrubbableBreadcrumb): void {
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
  if (typeof out.message === 'string') out.message = redactUrls(out.message);
}

/**
 * A scrubbed copy of the breadcrumb, or null to drop it.
 * - console: dropped. Logged errors can carry drizzle SQL and its parameters.
 * - touch and ui.*: component names only.
 * - navigation: route names only.
 * - fetch, xhr, http: method, host and status only.
 * - anything else: allowlisted data, URLs replaced.
 * Whatever the kind, a message that still carries SQL is replaced.
 */
export function scrubBreadcrumb<T extends ScrubbableBreadcrumb>(crumb: T): T | null {
  const category = crumb.category ?? '';
  if (category === 'console') return null;

  const out: ScrubbableBreadcrumb = { ...crumb };
  if (category === 'touch' || category.startsWith('ui.')) scrubTouch(out);
  else if (category === 'navigation') scrubNavigation(out);
  else if (HTTP_CATEGORIES.has(category)) scrubHttp(out);
  else scrubOther(out);

  if (typeof out.message === 'string' && containsSql(out.message)) out.message = '[redacted]';
  return out as T;
}

export type ScrubbableException = { type?: string; value?: string };

export type ScrubbableEvent = {
  message?: string;
  request?: unknown;
  user?: unknown;
  extra?: unknown;
  server_name?: unknown;
  contexts?: { device?: { name?: unknown } };
  breadcrumbs?: ScrubbableBreadcrumb[];
  exception?: { values?: ScrubbableException[] };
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
 * An exception value with URLs replaced, or, when it carries SQL or drizzle
 * parameters, just the error's class name. Mesa's own fixed messages (for
 * example "Home data query failed: recipes") carry neither and pass through.
 */
function scrubExceptionValue<E extends ScrubbableException>(exception: E): E {
  if (typeof exception.value !== 'string') return exception;
  const value = containsSql(exception.value) ? exception.type || 'Error' : redactUrls(exception.value);
  return { ...exception, value };
}

/**
 * Remove recipe content and identity from an error or transaction event:
 * - the whole `request` (body, cookies, headers, query string, URL),
 * - `user` (no id, no email, no IP) and `extra` (free-form, so unaudited),
 * - the device's name (`contexts.device.name`, `server_name`): it is often the
 *   owner's name,
 * - exception text that carries SQL (replaced by the class name), and URLs in
 *   the message and exception text,
 * - breadcrumbs, via scrubBreadcrumb (dropped ones are removed),
 * - span descriptions and URL-like span data (for transactions).
 *
 * Always returns the event: a crash is still worth reporting once cleaned.
 */
export function scrubEvent<T extends ScrubbableEvent>(event: T): T {
  const out: ScrubbableEvent = { ...event };
  out.request = undefined;
  out.user = undefined;
  out.extra = undefined;
  if (out.server_name !== undefined) out.server_name = undefined;
  if (out.contexts?.device && 'name' in out.contexts.device) {
    const { name: _deviceName, ...device } = out.contexts.device;
    out.contexts = { ...out.contexts, device };
  }
  if (typeof out.message === 'string') {
    out.message = containsSql(out.message) ? '[redacted]' : redactUrls(out.message);
  }
  if (out.exception?.values) {
    out.exception = { ...out.exception, values: out.exception.values.map(scrubExceptionValue) };
  }
  if (Array.isArray(out.breadcrumbs)) {
    out.breadcrumbs = out.breadcrumbs
      .map((crumb) => scrubBreadcrumb(crumb))
      .filter((crumb): crumb is ScrubbableBreadcrumb => crumb !== null);
  }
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
