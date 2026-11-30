/**
 * Image type allowlist for recipe images we store in the public bucket.
 *
 * Only raster formats the app renders are accepted. SVG in particular is
 * refused: served from our Storage origin it is an active document, not a
 * picture. The Content-Type header is attacker-controlled, so the bytes must
 * also start with the format's signature, and the stored type comes from the
 * bytes, not the header.
 */

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type AllowedImageType = (typeof ALLOWED_IMAGE_TYPES)[number];

/** "Image/PNG; charset=binary" → "image/png". Null when absent or empty. */
export function normalizeContentType(header: string | null): string | null {
  if (!header) return null;
  const type = header.split(';')[0].trim().toLowerCase();
  return type || null;
}

export function isAllowedImageType(type: string | null): type is AllowedImageType {
  return type !== null && (ALLOWED_IMAGE_TYPES as readonly string[]).includes(type);
}

const startsWith = (bytes: Uint8Array, signature: number[], offset = 0) =>
  bytes.length >= offset + signature.length &&
  signature.every((b, i) => bytes[offset + i] === b);

/** Identifies JPEG, PNG or WebP from leading bytes. Null for anything else. */
export function sniffImageType(bytes: Uint8Array): AllowedImageType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  // "RIFF" <4-byte size> "WEBP"
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) {
    return 'image/webp';
  }
  return null;
}

/**
 * The type to store, or null to reject. The header must name an allowed type
 * and the bytes must be an allowed type. They may disagree with each other
 * (CDNs often serve WebP under a .jpg's header); the bytes win.
 */
export function validateImage(
  contentTypeHeader: string | null,
  bytes: Uint8Array,
): AllowedImageType | null {
  if (!isAllowedImageType(normalizeContentType(contentTypeHeader))) return null;
  return sniffImageType(bytes);
}

export function extensionFor(type: AllowedImageType): string {
  return type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg';
}
