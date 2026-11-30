import { createClient } from 'jsr:@supabase/supabase-js@2';
import { downloadImage } from './imageDownload.ts';
import { extensionFor } from './imageType.ts';

const BUCKET = 'recipe-images';
// The download has its own timeout (imageDownload.ts). The Storage upload is a
// separate network call with no timeout of its own, so a hung upload would
// stall the whole import behind an image that is merely decorative.
const UPLOAD_TIMEOUT_MS = 10_000;

/** Reject after `ms` so a hung promise can't hold the function open. */
function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

/**
 * Download an image from sourceUrl, upload it to Supabase Storage, return the public URL.
 * Returns null on any failure — caller falls back to placeholder.
 */
export async function downloadAndStoreImage(
  sourceUrl: string,
  recipeId: string,
): Promise<string | null> {
  if (!sourceUrl) return null;

  const image = await downloadImage(sourceUrl);
  if (!image) return null;

  const filePath = `${recipeId}.${extensionFor(image.type)}`;

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );
    const { error } = await withTimeout(
      supabase.storage.from(BUCKET).upload(filePath, image.bytes, {
        contentType: image.type,
        upsert: true,
      }),
      UPLOAD_TIMEOUT_MS,
      '[image] storage upload',
    );

    if (error) {
      console.error('[image] upload error:', error.message);
      return null;
    }

    const { data } = supabase.storage.from(BUCKET).getPublicUrl(filePath);
    console.log('[image] stored:', data.publicUrl);
    return data.publicUrl;
  } catch (e) {
    console.error('[image] upload failed:', e);
    return null;
  }
}
