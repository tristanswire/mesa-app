import * as Crypto from 'expo-crypto';
import { File, Paths } from 'expo-file-system';
import { deleteCachedFile, reencodeImageFile } from '../lib/photoImport';
import { downloadFailureKind } from '../lib/imageMove';
import { saveRecipePhoto } from '../lib/recipePhoto';

/**
 * Pictures that arrive from the network, kept on the phone. Both paths end the
 * same way as a photo the user adds: re-encoded through ImageManipulator
 * (≤1600 px JPEG, no metadata) and moved into Documents/recipe-photos/ by
 * saveRecipePhoto. The raw bytes only ever sit in the cache directory, and are
 * deleted before these return.
 */

const DOWNLOAD_TIMEOUT_MS = 20_000;

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

/**
 * A real image extension for the raw file, so the native image loader never
 * has to guess. The bytes decide the format either way; JPEG is the fallback.
 */
function extensionFor(mediaType: string | null | undefined): string {
  return (mediaType && EXTENSIONS[mediaType]) || 'jpg';
}

/**
 * Re-encode a raw cached file into a recipe photo; always removes the raw
 * file. Returns the stored form, "recipe-photos/{file}".
 */
async function keepAsRecipePhoto(recipeId: string, rawUri: string): Promise<string> {
  let processedUri: string | null = null;
  try {
    processedUri = await reencodeImageFile(rawUri);
    // The previous image is passed as null: these paths only ever fill a
    // recipe with no local photo yet (a new import, or a remote URL).
    const uri = saveRecipePhoto(recipeId, processedUri, null);
    processedUri = null; // moved
    return uri;
  } finally {
    deleteCachedFile(rawUri);
    deleteCachedFile(processedUri);
  }
}

/** A link import's picture, sent in the import response as base64. */
export async function saveRecipeImageFromBase64(
  recipeId: string,
  base64: string,
  mediaType: string | null | undefined,
): Promise<string> {
  const ext = extensionFor(mediaType);
  const raw = new File(Paths.cache, `incoming-${Crypto.randomUUID()}.${ext}`);
  try {
    raw.create();
    raw.write(base64, { encoding: 'base64' });
  } catch (e) {
    deleteCachedFile(raw.uri);
    throw e;
  }
  return keepAsRecipePhoto(recipeId, raw.uri);
}

export type DownloadedImage =
  | { status: 'saved'; uri: string }
  /** Storage says the picture no longer exists (404, or 400 not_found). */
  | { status: 'gone' }
  /** Offline, timed out, a 5xx, or the bytes wouldn't decode: try again later. */
  | { status: 'retry' };

/** A picture at a remote URL (the old Storage bucket), downloaded once. */
export async function saveRecipeImageFromUrl(recipeId: string, url: string): Promise<DownloadedImage> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);
  let rawUri: string | null = null;
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      const body = await response.text().catch(() => '');
      return { status: downloadFailureKind(response.status, body) };
    }

    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length === 0) return { status: 'retry' };

    const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
    const raw = new File(Paths.cache, `incoming-${Crypto.randomUUID()}.${extensionFor(type)}`);
    rawUri = raw.uri;
    raw.create();
    raw.write(bytes);

    const uri = await keepAsRecipePhoto(recipeId, raw.uri);
    rawUri = null; // keepAsRecipePhoto removed it
    return { status: 'saved', uri };
  } catch (e) {
    console.error('[recipeImages] download failed', e instanceof Error ? e.name : typeof e);
    return { status: 'retry' };
  } finally {
    clearTimeout(timer);
    deleteCachedFile(rawUri);
  }
}
