import { declaredLengthExceeds, isBlockedIp, parseIPv4, parseIPv6, readCapped, SizeLimitError } from './net.ts';

/**
 * Request-side helpers: CORS, the device header, the caller's IP, and the
 * size-capped JSON body read.
 */

/** 7 MB: a 5 MB photo is ~6.7 MB once base64-encoded, plus JSON framing. */
export const MAX_REQUEST_BYTES = 7 * 1024 * 1024;

/**
 * The app is native and sends no Origin, so it needs no CORS headers. Browsers
 * only get an Access-Control-Allow-Origin back from the marketing site.
 */
export const ALLOWED_ORIGINS: readonly string[] = ['https://mesa-marketing-one.vercel.app'];

export function corsHeadersFor(origin: string | null): Record<string, string> {
  const headers: Record<string, string> = { Vary: 'Origin' };
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Headers'] = 'authorization, x-client-info, apikey, content-type, x-mesa-device';
    headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
  }
  return headers;
}

export const DEVICE_HEADER = 'x-mesa-device';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The app's guest user id (a UUID from expo-crypto), lowercased; null if missing or malformed. */
export function parseDeviceId(headers: Headers): string | null {
  const raw = headers.get(DEVICE_HEADER)?.trim();
  return raw && UUID_RE.test(raw) ? raw.toLowerCase() : null;
}

/**
 * The caller's IP: the first X-Forwarded-For entry (set by Supabase's edge
 * gateway), then X-Real-IP. Null when neither holds a parseable public IP —
 * the per-IP limit is then skipped rather than lumping every such caller into
 * one shared bucket.
 */
export function clientIp(headers: Headers): string | null {
  const candidates = [
    headers.get('x-forwarded-for')?.split(',')[0],
    headers.get('x-real-ip') ?? undefined,
  ];
  for (const raw of candidates) {
    const ip = raw?.trim().toLowerCase();
    if (ip && (parseIPv4(ip) || parseIPv6(ip)) && !isBlockedIp(ip)) return ip;
  }
  return null;
}

export type BodyResult =
  | { ok: true; body: unknown }
  | { ok: false; reason: 'too_large' | 'invalid_json' };

/**
 * Rejects on a declared Content-Length over the cap without reading anything,
 * and caps the actual read at the same limit for bodies that don't declare one
 * (or lie about it).
 */
export async function readJsonBody(req: Request, maxBytes = MAX_REQUEST_BYTES): Promise<BodyResult> {
  if (declaredLengthExceeds(req.headers, maxBytes)) return { ok: false, reason: 'too_large' };

  let bytes: Uint8Array;
  try {
    ({ bytes } = await readCapped(req.body, maxBytes, 'reject'));
  } catch (e) {
    if (e instanceof SizeLimitError) return { ok: false, reason: 'too_large' };
    throw e;
  }

  try {
    return { ok: true, body: JSON.parse(new TextDecoder().decode(bytes)) };
  } catch {
    return { ok: false, reason: 'invalid_json' };
  }
}
