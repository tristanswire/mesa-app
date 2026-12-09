/**
 * The per-IP rate limit counts a keyed hash of the caller's IP, never the IP:
 * HMAC-SHA256(ip, IP_HASH_SECRET), as lowercase hex. The same IP always gives
 * the same hash under one secret, so counting works; without the secret the
 * hash can't be reversed by hashing every IPv4 address, as a plain SHA-256
 * could.
 *
 * Rotating the secret resets everyone's per-IP count, which is harmless.
 */

export const IP_HASH_SECRET_ENV = 'IP_HASH_SECRET';

const encoder = new TextEncoder();

function toHex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** HMAC-SHA256 of the IP, keyed by the secret, as 64 lowercase hex chars. */
export async function hashIp(ip: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(ip.trim().toLowerCase()));
  return toHex(signature);
}

/**
 * The per-IP key for this request, or null when the per-IP limit has to be
 * skipped: no usable IP, or no secret. There is deliberately no fallback to
 * the raw IP.
 */
export async function ipKey(ip: string | null, secret: string | null | undefined): Promise<string | null> {
  if (ip === null || !secret) return null;
  return await hashIp(ip, secret);
}
