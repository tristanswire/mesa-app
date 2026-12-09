import { type AllowedImageType, validateImage } from './imageType.ts';
import {
  declaredLengthExceeds,
  readCapped,
  type Resolver,
  safeFetch,
  SizeLimitError,
  UnsafeUrlError,
} from './net.ts';
import { errorFields, hostOf, log } from './log.ts';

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
      log.warn('image download: non-OK response', { status: response.status, host: hostOf(url) });
      return null;
    }
    if (declaredLengthExceeds(response.headers, MAX_IMAGE_BYTES)) {
      await response.body?.cancel();
      log.warn('image download: declared length over limit', {
        bytes: Number(response.headers.get('content-length')),
        host: hostOf(url),
      });
      return null;
    }

    const { bytes } = await readCapped(response.body, MAX_IMAGE_BYTES, 'reject');
    const type = validateImage(response.headers.get('content-type'), bytes);
    if (!type) {
      log.warn('image download: rejected type', {
        type: response.headers.get('content-type'),
        host: hostOf(url),
      });
      return null;
    }
    return { bytes, type };
  } catch (e) {
    if (e instanceof UnsafeUrlError) log.warn('image download: blocked', { host: hostOf(sourceUrl) });
    else if (e instanceof SizeLimitError) log.warn('image download: too large, stopped streaming', { host: hostOf(sourceUrl) });
    else log.warn('image download failed', { host: hostOf(sourceUrl), ...errorFields(e) });
    return null;
  } finally {
    clearTimeout(timer);
  }
}

