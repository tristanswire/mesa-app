/**
 * Outbound-fetch safety for the import function: SSRF guards, manual redirect
 * handling, and size-capped body reads.
 *
 * Every URL this function fetches (the recipe page and its hero image) comes
 * from the caller or from a page the caller chose, so none of it is trusted.
 * Before each request — including every redirect hop — the target must be
 * http(s) on port 80/443 and every address its host resolves to must be public.
 *
 * Known residual risk: DNS is resolved here and again by fetch() itself, so a
 * host that answers with a public address for the check and a private one for
 * the fetch (DNS rebinding) is not caught. Deno's fetch can't be pinned to a
 * pre-resolved address without breaking TLS/SNI.
 */

/** A request was refused by policy (bad scheme/port/host, redirect loop). */
export class UnsafeUrlError extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = 'UnsafeUrlError';
  }
}

/** A body exceeded its byte cap. */
export class SizeLimitError extends Error {
  constructor(public readonly limit: number) {
    super(`body exceeded ${limit} bytes`);
    this.name = 'SizeLimitError';
  }
}

export type Resolver = (hostname: string) => Promise<string[]>;

export const MAX_REDIRECTS = 3;
const ALLOWED_PORTS = new Set(['', '80', '443']);
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

// ── IP parsing ────────────────────────────────────────────────────────────────

/** Strict dotted-quad decimal. Returns the four octets, or null. */
export function parseIPv4(s: string): number[] | null {
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(s)) return null;
  const octets = s.split('.').map(Number);
  return octets.every((o) => o <= 255) ? octets : null;
}

/**
 * Parses an IPv6 address (optionally with a zone id or a dotted-quad tail)
 * into eight 16-bit groups, or null.
 */
export function parseIPv6(input: string): number[] | null {
  let s = input;
  const zone = s.indexOf('%');
  if (zone >= 0) s = s.slice(0, zone);
  if (!s.includes(':')) return null;

  // Rewrite a trailing dotted quad ("::ffff:1.2.3.4") as two hex groups.
  const lastColon = s.lastIndexOf(':');
  const tail = s.slice(lastColon + 1);
  if (tail.includes('.')) {
    const v4 = parseIPv4(tail);
    if (!v4) return null;
    const hi = ((v4[0] << 8) | v4[1]).toString(16);
    const lo = ((v4[2] << 8) | v4[3]).toString(16);
    s = `${s.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const halves = s.split('::');
  if (halves.length > 2) return null;
  const toGroups = (part: string) => (part === '' ? [] : part.split(':'));
  const head = toGroups(halves[0]);
  const rest = halves.length === 2 ? toGroups(halves[1]) : [];
  const all = [...head, ...rest];
  if (!all.every((g) => /^[0-9a-f]{1,4}$/i.test(g))) return null;

  if (halves.length === 1) {
    if (head.length !== 8) return null;
    return head.map((g) => parseInt(g, 16));
  }
  if (all.length > 7) return null;
  const zeros = new Array(8 - all.length).fill('0');
  return [...head, ...zeros, ...rest].map((g) => parseInt(g, 16));
}

function isBlockedIPv4([a, b, c]: number[]): boolean {
  return (
    a === 0 || // "this network"
    a === 10 || // private
    a === 127 || // loopback
    (a === 100 && b >= 64 && b <= 127) || // CGNAT 100.64/10
    (a === 169 && b === 254) || // link-local, incl. cloud metadata
    (a === 172 && b >= 16 && b <= 31) || // private
    (a === 192 && b === 168) || // private
    (a === 192 && b === 0 && c === 0) || // IETF protocol assignments
    (a === 198 && (b === 18 || b === 19)) || // benchmarking
    a >= 224 // multicast, reserved, broadcast
  );
}

function v4FromGroups(hi: number, lo: number): number[] {
  return [hi >> 8, hi & 0xff, lo >> 8, lo & 0xff];
}

function isBlockedIPv6(g: number[]): boolean {
  const firstSixZero = g.slice(0, 6).every((x) => x === 0);
  // ::, ::1 and IPv4-compatible ::a.b.c.d — judged by the embedded IPv4 (which
  // makes :: and ::1 fall into 0.0.0.0/8).
  if (firstSixZero) return isBlockedIPv4(v4FromGroups(g[6], g[7]));
  // IPv4-mapped ::ffff:a.b.c.d
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) {
    return isBlockedIPv4(v4FromGroups(g[6], g[7]));
  }
  // NAT64 64:ff9b::/96
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) {
    return isBlockedIPv4(v4FromGroups(g[6], g[7]));
  }
  // 6to4 2002::/16 embeds an IPv4 in groups 1–2
  if (g[0] === 0x2002) return isBlockedIPv4(v4FromGroups(g[1], g[2]));
  return (
    (g[0] & 0xfe00) === 0xfc00 || // unique local fc00::/7
    (g[0] & 0xffc0) === 0xfe80 || // link-local fe80::/10
    (g[0] & 0xffc0) === 0xfec0 || // deprecated site-local fec0::/10
    (g[0] & 0xff00) === 0xff00 // multicast ff00::/8
  );
}

/**
 * True when the address must not be fetched. Anything that doesn't parse as
 * an IP is treated as blocked (fail closed).
 */
export function isBlockedIp(address: string): boolean {
  const v4 = parseIPv4(address);
  if (v4) return isBlockedIPv4(v4);
  const v6 = parseIPv6(address);
  if (v6) return isBlockedIPv6(v6);
  return true;
}

// ── URL policy ────────────────────────────────────────────────────────────────

/** Resolves A and AAAA records. Lookup failures just contribute no addresses. */
export const resolveHost: Resolver = async (hostname) => {
  const results = await Promise.allSettled([
    Deno.resolveDns(hostname, 'A'),
    Deno.resolveDns(hostname, 'AAAA'),
  ]);
  return results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
};

/**
 * Throws UnsafeUrlError unless the URL is http(s), on port 80/443, without
 * credentials, and every address its host resolves to is public.
 */
export async function assertPublicUrl(
  input: string | URL,
  resolve: Resolver = resolveHost,
): Promise<URL> {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new UnsafeUrlError('unparseable URL');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new UnsafeUrlError(`scheme ${url.protocol} not allowed`);
  }
  if (!ALLOWED_PORTS.has(url.port)) {
    throw new UnsafeUrlError(`port ${url.port} not allowed`);
  }
  if (url.username || url.password) {
    throw new UnsafeUrlError('credentials in URL not allowed');
  }

  // WHATWG URL parsing has already normalized odd IPv4 spellings
  // ("2130706433", "0x7f.1") to dotted quads, and wraps IPv6 in brackets.
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  const literal = host.startsWith('[') ? host.slice(1, -1) : host;

  if (parseIPv4(literal) || parseIPv6(literal)) {
    if (isBlockedIp(literal)) throw new UnsafeUrlError(`address ${literal} is not public`);
    return url;
  }

  if (host === 'localhost' || host.endsWith('.localhost')) {
    throw new UnsafeUrlError('localhost not allowed');
  }

  const addresses = await resolve(host);
  if (addresses.length === 0) throw new UnsafeUrlError(`${host} did not resolve`);
  const blocked = addresses.find(isBlockedIp);
  if (blocked) throw new UnsafeUrlError(`${host} resolves to non-public ${blocked}`);
  return url;
}

export interface SafeFetchOptions {
  headers?: HeadersInit;
  signal?: AbortSignal;
  maxRedirects?: number;
  fetchImpl?: typeof fetch;
  resolve?: Resolver;
}

/**
 * GET with redirects followed by hand (at most `maxRedirects`), re-checking the
 * policy on every hop. Returns the first non-redirect response, whatever its
 * status. Throws UnsafeUrlError on a policy violation; network errors and
 * aborts propagate as thrown by fetch.
 */
export async function safeFetch(
  input: string,
  options: SafeFetchOptions = {},
): Promise<{ response: Response; url: string }> {
  const {
    headers,
    signal,
    maxRedirects = MAX_REDIRECTS,
    fetchImpl = fetch,
    resolve = resolveHost,
  } = options;

  let current: URL;
  try {
    current = new URL(input);
  } catch {
    throw new UnsafeUrlError('unparseable URL');
  }

  for (let hop = 0; ; hop++) {
    await assertPublicUrl(current, resolve);
    const response = await fetchImpl(current.toString(), { headers, signal, redirect: 'manual' });

    if (!REDIRECT_STATUSES.has(response.status)) {
      return { response, url: current.toString() };
    }

    await response.body?.cancel();
    if (hop >= maxRedirects) throw new UnsafeUrlError(`more than ${maxRedirects} redirects`);

    const location = response.headers.get('location');
    if (!location) throw new UnsafeUrlError('redirect without Location');
    try {
      current = new URL(location, current);
    } catch {
      throw new UnsafeUrlError('unparseable redirect Location');
    }
  }
}

// ── Capped reads ──────────────────────────────────────────────────────────────

/**
 * Reads a byte stream up to `maxBytes`, cancelling it the moment the cap is
 * crossed so the rest is never downloaded.
 *
 *   'truncate' — return the first `maxBytes` bytes with truncated: true.
 *   'reject'   — throw SizeLimitError.
 */
export async function readCapped(
  body: ReadableStream<Uint8Array> | null,
  maxBytes: number,
  onExceed: 'truncate' | 'reject',
): Promise<{ bytes: Uint8Array; truncated: boolean }> {
  if (!body) return { bytes: new Uint8Array(0), truncated: false };

  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let truncated = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (total + value.byteLength > maxBytes) {
        await reader.cancel().catch(() => {});
        if (onExceed === 'reject') throw new SizeLimitError(maxBytes);
        chunks.push(value.subarray(0, maxBytes - total));
        total = maxBytes;
        truncated = true;
        break;
      }
      chunks.push(value);
      total += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { bytes, truncated };
}

/** True when a Content-Length header is present, numeric, and above the cap. */
export function declaredLengthExceeds(headers: Headers, maxBytes: number): boolean {
  const raw = headers.get('content-length');
  if (raw === null || !/^\d+$/.test(raw.trim())) return false;
  return Number(raw.trim()) > maxBytes;
}
