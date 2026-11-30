import { type AllowedImageType, validateImage } from './imageType.ts';
import {
  declaredLengthExceeds,
  readCapped,
  type Resolver,
  safeFetch,
  SizeLimitError,
  UnsafeUrlError,
} from './net.ts';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 10_000;

export interface DownloadDeps {
  fetchImpl?: typeof fetch;
  resolve?: Resolver;
  timeoutMs?: number;
}

/**
 * Downloads and validates an image. Null on any failure, with the reason
 * logged: a non-public target, a non-2xx status, a body over 5 MB (stopped
 * mid-stream), or anything that isn't JPEG/PNG/WebP by both header and bytes.
 */
export async function downloadImage(
  sourceUrl: string,
  deps: DownloadDeps = {},
): Promise<{ bytes: Uint8Array; type: AllowedImageType } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), deps.timeoutMs ?? FETCH_TIMEOUT_MS);

  try {
    const { response, url } = await safeFetch(sourceUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MesaBot/1.0)' },
      signal: controller.signal,
      fetchImpl: deps.fetchImpl,
      resolve: deps.resolve,
    });

    if (!response.ok) {
      await response.body?.cancel();
      console.error('[image] non-OK response:', response.status, url);
      return null;
    }
    if (declaredLengthExceeds(response.headers, MAX_IMAGE_BYTES)) {
      await response.body?.cancel();
      console.error('[image] declared length over limit:', response.headers.get('content-length'), url);
      return null;
    }

    const { bytes } = await readCapped(response.body, MAX_IMAGE_BYTES, 'reject');
    const type = validateImage(response.headers.get('content-type'), bytes);
    if (!type) {
      console.error('[image] rejected type:', response.headers.get('content-type'), url);
      return null;
    }
    return { bytes, type };
  } catch (e) {
    if (e instanceof UnsafeUrlError) console.error('[image] blocked:', e.message, sourceUrl);
    else if (e instanceof SizeLimitError) console.error('[image] too large (stopped streaming):', sourceUrl);
    else console.error('[image] download failed:', e);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

