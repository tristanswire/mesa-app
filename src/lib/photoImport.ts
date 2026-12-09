import { Alert, Linking } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File, Paths } from 'expo-file-system';

/**
 * Longest edge of the uploaded image. Recipe text stays legible to the vision
 * model well below original camera resolution, and a 12MP iPhone shot is ~4000px
 * — sending that raw is several megabytes of base64 over cellular for no gain.
 */
const MAX_EDGE_PX = 1600;

/** JPEG quality. 0.8 is visually clean on text while roughly halving the payload. */
const JPEG_QUALITY = 0.8;

/**
 * Server's decoded-size cap is 5MB. Base64 inflates by 4/3, so we check the
 * encoded length against the same effective budget before spending a request.
 */
const MAX_DECODED_BYTES = 5 * 1024 * 1024;

export type PhotoSource = 'camera' | 'library';

export type PhotoResult =
  | { status: 'ok'; base64: string }
  | { status: 'cancelled' }
  | { status: 'error'; message: string };

/**
 * A processed JPEG on disk (cache dir), plus the picker's own copy of the
 * original, which the caller deletes once it is done. `base64` is populated
 * only on request.
 */
export type ProcessedPhoto = { uri: string; base64: string | null; pickedUri: string };

export type PhotoFileResult =
  | { status: 'ok'; uri: string }
  | { status: 'cancelled' }
  | { status: 'error'; message: string };

/**
 * Prompts for the permission this source needs. Returns false (after showing a
 * Settings alert) when the user has denied it and iOS will no longer re-prompt.
 */
async function ensurePermission(source: PhotoSource): Promise<boolean> {
  const result =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

  if (result.granted) return true;

  // `canAskAgain: false` means the system dialog will never show again — the
  // only path forward is Settings, so say so rather than silently failing.
  const body =
    source === 'camera'
      ? 'Mesa needs camera access to photograph a recipe.'
      : 'Mesa needs photo access to import a recipe from your library.';

  Alert.alert(
    source === 'camera' ? 'Camera access needed' : 'Photo access needed',
    result.canAskAgain ? body : `${body}\n\nYou can turn it on in Settings.`,
    result.canAskAgain
      ? [{ text: 'OK' }]
      : [
          { text: 'Not now', style: 'cancel' },
          { text: 'Open Settings', onPress: () => void Linking.openSettings() },
        ],
  );

  return false;
}

/**
 * Downscale + transcode to JPEG, then base64-encode.
 *
 * The transcode is load-bearing, not an optimization: iPhones shoot HEIC by
 * default and the Edge Function rejects it outright (Claude vision accepts only
 * JPEG/PNG/WebP/GIF). Saving through SaveFormat.JPEG normalizes every input —
 * HEIC, PNG, whatever the library hands back — to a format the server accepts.
 */
async function processImage(
  uri: string,
  width: number,
  height: number,
  wantBase64: boolean,
): Promise<ProcessedPhoto | null> {
  const context = ImageManipulator.manipulate(uri);

  // Resize only when the image exceeds the cap, and constrain the longer edge
  // so the aspect ratio is preserved (the other dimension is derived).
  const longestEdge = Math.max(width, height);
  if (longestEdge > MAX_EDGE_PX) {
    context.resize(width >= height ? { width: MAX_EDGE_PX } : { height: MAX_EDGE_PX });
  }

  const rendered = await context.renderAsync();
  const saved = await rendered.saveAsync({
    compress: JPEG_QUALITY,
    format: SaveFormat.JPEG,
    // Skipped for the save-to-disk path — encoding a 1600px JPEG to base64 we
    // never read is pure cost.
    base64: wantBase64,
  });

  if (!saved.uri) return null;
  return { uri: saved.uri, base64: saved.base64 ?? null, pickedUri: uri };
}

/**
 * Re-encode any local image file (JPEG, PNG, WebP, HEIC) as a JPEG in the
 * cache directory: longest side at most 1600, quality 0.8. Returns the new
 * file's URI; the caller moves or deletes it.
 *
 * Every photo Mesa keeps or sends goes through ImageManipulator like this.
 * The re-encode writes fresh pixels with no EXIF, so no GPS position, camera
 * or timestamp metadata survives from the source.
 */
export async function reencodeImageFile(uri: string): Promise<string> {
  const original = await ImageManipulator.manipulate(uri).renderAsync();
  let image = original;
  try {
    if (Math.max(original.width, original.height) > MAX_EDGE_PX) {
      image = await ImageManipulator.manipulate(original)
        .resize(original.width >= original.height ? { width: MAX_EDGE_PX } : { height: MAX_EDGE_PX })
        .renderAsync();
    }
    const saved = await image.saveAsync({ compress: JPEG_QUALITY, format: SaveFormat.JPEG });
    if (!saved.uri) throw new Error('re-encode produced no file');
    return saved.uri;
  } finally {
    if (image !== original) image.release();
    original.release();
  }
}

/**
 * Delete a file Mesa wrote into the cache directory: a picker copy, a
 * shrunken import JPEG, a downloaded or decoded picture. Anything outside the
 * cache directory is left alone (a library photo the picker handed over in
 * place, a saved recipe photo). Never throws.
 */
export function deleteCachedFile(uri: string | null | undefined): void {
  if (!uri) return;
  try {
    if (!uri.startsWith(Paths.cache.uri)) return;
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch (e) {
    console.error('[photoImport] failed to delete cached file', e);
  }
}

/**
 * Permission → picker → downscale → JPEG transcode. The shared half of both
 * photo features; callers decide whether they need base64 (import upload) or
 * the file on disk (user-added recipe photo).
 */
async function pickAndProcess(
  source: PhotoSource,
  wantBase64: boolean,
): Promise<{ status: 'ok'; photo: ProcessedPhoto } | { status: 'cancelled' } | { status: 'error'; message: string }> {
  const permitted = await ensurePermission(source);
  if (!permitted) return { status: 'cancelled' };

  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    // Full quality here — compression happens once, during the resize pass
    // below, so we don't stack two lossy JPEG encodes on the same pixels.
    quality: 1,
    exif: false,
  };

  const picked =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);

  if (picked.canceled) return { status: 'cancelled' };

  const asset = picked.assets?.[0];
  if (!asset?.uri) {
    return { status: 'error', message: "We couldn't read that photo. Try taking it again." };
  }

  let photo: ProcessedPhoto | null = null;
  try {
    photo = await processImage(asset.uri, asset.width, asset.height, wantBase64);
  } finally {
    // The picker's copy is the full-size original, metadata and all. Only the
    // processed JPEG is used from here on.
    if (!photo) deleteCachedFile(asset.uri);
  }
  if (!photo) {
    return { status: 'error', message: "We couldn't process that photo. Try another one." };
  }
  return { status: 'ok', photo };
}

/** Decoded byte length of a base64 string, without allocating the buffer. */
function base64ByteLength(b64: string): number {
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - padding;
}

/**
 * Full capture path: permission → picker → downscale/transcode → base64.
 * Every failure is returned as a user-facing message; nothing throws.
 */
export async function captureRecipePhoto(source: PhotoSource): Promise<PhotoResult> {
  try {
    const result = await pickAndProcess(source, true);
    if (result.status !== 'ok') return result;

    // The photo now lives in memory as base64, which is all the import sends.
    // Delete both files now, so nothing is left behind whether the import
    // then succeeds, fails or is cancelled.
    deleteCachedFile(result.photo.uri);
    deleteCachedFile(result.photo.pickedUri);

    const base64 = result.photo.base64;
    if (!base64) {
      return { status: 'error', message: "We couldn't process that photo. Try another one." };
    }

    // Belt and braces: the resize should always land well under the cap, but a
    // pathologically large source shouldn't burn a round trip to find out.
    if (base64ByteLength(base64) > MAX_DECODED_BYTES) {
      return { status: 'error', message: 'That photo is too large. Try a smaller one.' };
    }

    return { status: 'ok', base64 };
  } catch (e) {
    console.error('[photoImport] capture failed', e);
    return { status: 'error', message: "We couldn't process that photo. Try another one." };
  }
}

/**
 * Same capture pipeline, but the result stays a file. Used for user-added
 * recipe photos, which are stored locally and never uploaded — the returned
 * URI points into the cache directory, so callers must move it somewhere
 * durable (see saveRecipePhoto in src/lib/recipePhoto.ts).
 */
export async function captureRecipePhotoFile(source: PhotoSource): Promise<PhotoFileResult> {
  try {
    const result = await pickAndProcess(source, false);
    if (result.status !== 'ok') return result;
    // The processed JPEG is the one kept (the caller moves it); the picker's
    // full-size copy goes now.
    deleteCachedFile(result.photo.pickedUri);
    return { status: 'ok', uri: result.photo.uri };
  } catch (e) {
    console.error('[photoImport] capture-to-file failed', e);
    return { status: 'error', message: "We couldn't process that photo. Try another one." };
  }
}
