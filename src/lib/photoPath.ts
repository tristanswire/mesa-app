/**
 * How recipes.image_url holds a picture. The one helper every read and write
 * of that column goes through (src/data/recipeImage.ts binds it to the real
 * documents directory).
 *
 * Stored forms:
 *   - "recipe-photos/{file}.jpg": a picture on the phone, as a path relative to
 *     the app's documents directory. Never an absolute file:// path: iOS can
 *     move the app's container (a restore, a reinstall, sometimes an update),
 *     which would break every absolute path while the files are still there.
 *   - "https://…": a remote picture not yet moved to the phone (an old Storage
 *     bucket URL; src/data/imageMove.ts moves those).
 *   - null: no picture.
 *
 * Legacy form, rewritten once by migrateStoredImage: an absolute
 * "file:///…/Documents/recipe-photos/{file}.jpg".
 *
 * Pure (no expo imports) so it can be tested under Deno.
 */

export const PHOTO_DIR_NAME = 'recipe-photos';
const PREFIX = `${PHOTO_DIR_NAME}/`;

/** A single safe file name: no separators, no "..", nothing hidden. */
function isSafeFileName(name: string): boolean {
  return name.length > 0 && !name.includes('/') && !name.includes('\\') && name !== '.' && name !== '..' && !name.startsWith('.');
}

/** True for the stored relative form "recipe-photos/{file}". */
export function isStoredPhotoName(value: string | null | undefined): value is string {
  return typeof value === 'string' && value.startsWith(PREFIX) && isSafeFileName(value.slice(PREFIX.length));
}

/** The file name inside recipe-photos/ of a stored or legacy local value; null otherwise. */
export function photoFileName(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  if (isStoredPhotoName(value)) return value.slice(PREFIX.length);
  const legacy = legacyPhotoFileName(value);
  return legacy;
}

/**
 * The file name in a legacy absolute path: "file://…/recipe-photos/{file}".
 * Any container path is accepted, since the point is to survive one that moved.
 */
function legacyPhotoFileName(value: string): string | null {
  if (!value.startsWith('file://')) return null;
  const marker = `/${PHOTO_DIR_NAME}/`;
  const at = value.lastIndexOf(marker);
  if (at < 0) return null;
  let name = value.slice(at + marker.length);
  try {
    name = decodeURIComponent(name);
  } catch {
    return null;
  }
  return isSafeFileName(name) ? name : null;
}

/** True for a picture on the phone, in either stored or legacy form. */
export function isLocalPhoto(value: string | null | undefined): boolean {
  return photoFileName(value) !== null;
}

export function isRemoteImage(value: string | null | undefined): value is string {
  return typeof value === 'string' && /^https?:\/\//i.test(value);
}

/**
 * What to write to image_url for a picture: a local file becomes
 * "recipe-photos/{file}", a remote URL stays as it is, anything else is null.
 * Accepts the stored form, a file:// URI inside recipe-photos/, or an https URL.
 */
export function toStoredImage(value: string | null | undefined): string | null {
  const name = photoFileName(value);
  if (name !== null) return PREFIX + name;
  if (isRemoteImage(value)) return value.trim();
  return null;
}

/**
 * A stored value as a URI an <Image> can load, given the documents directory
 * URI ("file:///…/Documents/", with or without the trailing slash). Remote
 * URLs pass through; anything unrecognized gives null (the placeholder).
 */
export function resolveStoredImage(value: string | null | undefined, documentsUri: string): string | null {
  const name = photoFileName(value);
  if (name !== null) {
    const base = documentsUri.endsWith('/') ? documentsUri : `${documentsUri}/`;
    return `${base}${PREFIX}${encodeURIComponent(name)}`;
  }
  if (isRemoteImage(value)) return value.trim();
  return null;
}

/**
 * The one-time rewrite for a row: the new value when a legacy absolute local
 * path should become a file name, or null when the row is already fine (a
 * file name, a remote URL, or empty). Idempotent: its output never needs
 * rewriting again.
 */
export function migrateStoredImage(value: string | null | undefined): string | null {
  if (typeof value !== 'string' || isStoredPhotoName(value) || isRemoteImage(value)) return null;
  const name = legacyPhotoFileName(value);
  return name === null ? null : PREFIX + name;
}

/**
 * The one-time migration as data: for each row, the rewrite it needs, if any.
 * src/data/recipeImage.ts runs exactly these updates, each guarded on the old
 * value so a row changed in the meantime is left alone.
 */
export function planPhotoPathMigration(
  rows: ReadonlyArray<{ id: string; imageUrl: string | null }>,
): Array<{ id: string; from: string; to: string }> {
  const plan: Array<{ id: string; from: string; to: string }> = [];
  for (const row of rows) {
    const to = migrateStoredImage(row.imageUrl);
    if (to !== null && row.imageUrl !== null) plan.push({ id: row.id, from: row.imageUrl, to });
  }
  return plan;
}
