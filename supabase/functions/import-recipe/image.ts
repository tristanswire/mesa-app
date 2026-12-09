import { downloadImage } from './imageDownload.ts';
import type { AllowedImageType } from './imageType.ts';

/**
 * A link import's recipe picture, returned in the response for the app to
 * keep on the phone. Nothing is written to Storage: the server holds the bytes
 * only while the request runs.
 */
export type ResponseImage = { imageBase64: string; imageMediaType: AllowedImageType };

/**
 * Base64 without the call-stack limit of String.fromCharCode(...bytes): the
 * bytes go through in 32 KB chunks. Images are at most 5 MB (imageDownload.ts),
 * so the result is at most ~6.7 MB.
 */
export function bytesToBase64(bytes: Uint8Array): string {
  const CHUNK = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

/**
 * Download the picture (with every check in imageDownload.ts: public targets
 * only, JPEG/PNG/WebP by header and bytes, 5 MB cap, MesaBot user agent) and
 * encode it for the response. Null on any failure; the app then shows its
 * placeholder, as before.
 */
export async function fetchImageForResponse(sourceUrl: string): Promise<ResponseImage | null> {
  if (!sourceUrl) return null;
  const image = await downloadImage(sourceUrl);
  if (!image) return null;
  return { imageBase64: bytesToBase64(image.bytes), imageMediaType: image.type };
}
