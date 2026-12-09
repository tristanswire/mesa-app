import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import Anthropic from 'npm:@anthropic-ai/sdk@0.32.0';
import type { ImportResponse, ParsedRecipe, VisionMediaType } from './types.ts';
import { PHOTO_MEDIA_TYPES, VISION_MEDIA_TYPES } from './types.ts';
import { parseJsonLd } from './jsonld.ts';
import type { PartialRecipe } from './jsonld.ts';
import { annotateRecipe, buildFallbackRecipe } from './annotate.ts';
import { MAX_TEXT_CHARS, parseImageWithAI, parseTextWithAI, parseWithAI } from './parse.ts';
import { fetchImageForResponse } from './image.ts';
import { clientIp, corsHeadersFor, parseDeviceId, readJsonBody } from './http.ts';
import { readCapped, safeFetch, UnsafeUrlError } from './net.ts';
import { evaluateRateLimit } from './rateLimit.ts';
import { getUsageCounts, recordUsage } from './usage.ts';
import { IP_HASH_SECRET_ENV, ipKey } from './ipHash.ts';
import { errorFields, hostOf, log } from './log.ts';

function normalizeUrl(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      new URL(trimmed);
      return trimmed;
    } catch {
      return null;
    }
  }

  const withProtocol = `https://${trimmed}`;
  try {
    new URL(withProtocol);
    return withProtocol;
  } catch {
    return null;
  }
}

const BROWSER_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
};

const FETCH_TIMEOUT_MS = 15_000;
/** Recipe pages are read up to 3 MB; JSON-LD sits in <head>, so a prefix is enough. */
const MAX_HTML_BYTES = 3 * 1024 * 1024;

/**
 * The one message for every way a page fetch can fail — blocked target,
 * timeout, DNS failure, any HTTP status. Distinct messages per failure would
 * let a caller use this function to probe hosts and ports; the detail (with
 * the host only, never the full URL) goes to the server log.
 */
const FETCH_FAILED =
  "We couldn't load that page. Check the link and try again, or paste the recipe text into manual entry.";

/**
 * One attempt: SSRF-checked fetch with manual redirects, then a streamed read
 * that stops at 3 MB. The timeout covers the body read as well as the connect.
 * Returns the HTML, or null after logging why.
 */
async function fetchPageOnce(url: string, attempt: number): Promise<string | null | 'blocked'> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const { response, url: finalUrl } = await safeFetch(url, {
      headers: BROWSER_HEADERS,
      signal: controller.signal,
    });
    if (!response.ok) {
      await response.body?.cancel();
      log.warn('page fetch: non-OK response', { attempt, status: response.status, host: hostOf(finalUrl) });
      return null;
    }
    const { bytes, truncated } = await readCapped(response.body, MAX_HTML_BYTES, 'truncate');
    if (truncated) log.info('page fetch: truncated', { bytes: MAX_HTML_BYTES, host: hostOf(finalUrl) });
    return new TextDecoder().decode(bytes);
  } catch (e) {
    if (e instanceof UnsafeUrlError) {
      log.warn('page fetch: blocked', { host: hostOf(url) });
      return 'blocked';
    }
    log.warn('page fetch failed', { attempt, host: hostOf(url), ...errorFields(e) });
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches the page, retrying once after 1s on any failure except a policy
 * block (a blocked target stays blocked). Recipe sites are flaky enough that a
 * single attempt makes the whole import non-deterministic.
 */
async function fetchPage(url: string): Promise<string | null> {
  for (let attempt = 1; attempt <= 2; attempt++) {
    if (attempt > 1) await new Promise((resolve) => setTimeout(resolve, 1000));
    const result = await fetchPageOnce(url, attempt);
    if (result === 'blocked') return null;
    if (result !== null) return result;
  }
  return null;
}

serve(async (req) => {
  const cors = corsHeadersFor(req.headers.get('origin'));
  const respond = (body: ImportResponse, status = 200, extra: Record<string, string> = {}) =>
    jsonResponse(body, status, { ...cors, ...extra });

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }
  if (req.method !== 'POST') {
    return respond({ success: false, error: INVALID_REQUEST }, 405, { Allow: 'POST, OPTIONS' });
  }

  try {
    // Cheap rejections first: the device header is checked before the body is
    // read, the body read is size-capped (readJsonBody), and nothing fetches a
    // URL or calls a model until the rate limit has passed and been recorded.
    const deviceId = parseDeviceId(req.headers);
    if (!deviceId) {
      log.warn('rejected: missing or malformed x-mesa-device');
      return respond({ success: false, error: INVALID_REQUEST }, 400);
    }

    const bodyResult = await readJsonBody(req);
    if (!bodyResult.ok) {
      if (bodyResult.reason === 'too_large') {
        log.warn('rejected: request body over limit');
        return respond({ success: false, error: REQUEST_TOO_LARGE }, 413);
      }
      return respond({ success: false, error: INVALID_REQUEST });
    }

    const input = resolveMode(bodyResult.body);

    if (input.mode === 'invalid') {
      // input.error is one of this file's fixed messages, never request content.
      log.warn('rejected: invalid request', { detail: input.error });
      return respond({ success: false, error: input.error });
    }

    // ── Rate limit ──────────────────────────────────────────────────────
    // Fails closed: if usage can't be counted or recorded, nothing runs, so
    // an outage of the usage table can't turn into unmetered model calls.
    // The per-IP limit counts a keyed hash of the IP (ipHash.ts); the raw IP
    // is never stored or logged. Without the secret, or without an IP, that
    // limit is skipped rather than falling back to the raw IP.
    const ip = clientIp(req.headers);
    const secret = Deno.env.get(IP_HASH_SECRET_ENV);
    if (!secret) warnMissingSecretOnce();
    else if (ip === null) log.warn('no client IP in headers; per-IP limit skipped');
    try {
      const ipHash = await ipKey(ip, secret);
      const decision = evaluateRateLimit(await getUsageCounts(deviceId, ipHash));
      if (!decision.allowed) {
        log.warn('rate limited', { reason: decision.reason });
        return respond({ success: false, error: decision.message }, 429, {
          'Retry-After': String(decision.retryAfterSeconds),
        });
      }
      await recordUsage(deviceId, ipHash);
    } catch (e) {
      log.error('usage check failed; refusing request', errorFields(e));
      return respond({ success: false, error: SERVICE_UNAVAILABLE }, 503);
    }

    // Photo and text share the URL path's model, validation, retry, and
    // ingredient cleanup — they differ only in prompt and input shape, and
    // neither has a source image to return.
    if (input.mode === 'photo' || input.mode === 'text') {
      const anthropic = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY')! });
      log.info('import', { mode: input.mode });

      const result =
        input.mode === 'photo'
          ? await parseImageWithAI(input.imageBase64, input.mediaType, anthropic)
          : await parseTextWithAI(input.text, anthropic);

      if ('error' in result) {
        return respond({ success: false, error: result.error });
      }

      return respond({ success: true, recipe: result });
    }

    const normalizedUrl = normalizeUrl(input.url);
    if (!normalizedUrl) {
      return respond({ success: false, error: "That doesn't look like a valid URL." });
    }

    const html = await fetchPage(normalizedUrl);
    if (html === null) {
      return respond({ success: false, error: FETCH_FAILED });
    }

    const anthropic = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY')! });

    // Pass 1 — JSON-LD + AI annotation.
    // Only a parseJsonLd() failure may fall through to Pass 2. Once we have a
    // valid JSON-LD recipe, an annotation failure degrades to plain steps
    // rather than throwing away a good parse for the flakier full-AI path.
    let partial: PartialRecipe | null = null;
    try {
      partial = parseJsonLd(html);
    } catch (e) {
      log.warn('parseJsonLd threw; falling back to full AI parse', errorFields(e));
    }

    if (partial) {
      log.info('import', {
        mode: 'url',
        path: 'json-ld',
        ingredients: partial.ingredients.length,
        steps: partial.plainSteps.length,
      });

      let recipe: ParsedRecipe;
      try {
        recipe = await annotateRecipe(partial, anthropic);
      } catch (e) {
        log.warn('annotateRecipe threw; returning un-annotated JSON-LD recipe', errorFields(e));
        recipe = buildFallbackRecipe(partial);
      }

      return respond({ success: true, recipe: await withImage(recipe) });
    }

    // Pass 2 — AI full parse
    log.info('import', { mode: 'url', path: 'full-ai' });
    const result = await parseWithAI(html, anthropic);

    if ('error' in result) {
      return respond({ success: false, error: result.error });
    }

    return respond({ success: true, recipe: await withImage(result) });
  } catch (e) {
    log.error('unhandled error', errorFields(e));
    return respond({ success: false, error: 'Something went wrong. Please try again.' });
  }
});

const INVALID_REQUEST = 'Invalid import request.';
const REQUEST_TOO_LARGE = 'That import is too large. Try a smaller photo or shorter text.';
const SERVICE_UNAVAILABLE = "Mesa's recipe service is temporarily unavailable. Please try again in a few minutes.";
const PHOTO_TOO_LARGE = 'That photo is too large. Try a smaller one.';
/** ~5MB decoded. Base64 inflates by 4/3, so the encoded string is ~6.7MB. */
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

type ImportMode =
  | { mode: 'url'; url: string }
  | { mode: 'photo'; imageBase64: string; mediaType: VisionMediaType }
  | { mode: 'text'; text: string }
  | { mode: 'invalid'; error: string };

const isNonEmptyString = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0;

/** Decoded byte length of a base64 string, without allocating the buffer. */
function base64ByteLength(b64: string): number {
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - padding;
}

/**
 * Resolve which of the three input modes a request is using. Exactly one must
 * be present — zero modes or several is a client bug, and guessing between them
 * would silently import the wrong thing.
 */
function resolveMode(body: unknown): ImportMode {
  if (!body || typeof body !== 'object') {
    return { mode: 'invalid', error: INVALID_REQUEST };
  }

  const b = body as Partial<Record<'url' | 'imageBase64' | 'mediaType' | 'text', unknown>>;
  // Presence, not validity: a present-but-malformed field still selects its
  // mode, so the caller gets that mode's specific error rather than a generic
  // "invalid request" that hides which field is wrong.
  const present = (['url', 'imageBase64', 'text'] as const).filter(
    (key) => b[key] !== undefined && b[key] !== null,
  );

  if (present.length !== 1) {
    return { mode: 'invalid', error: INVALID_REQUEST };
  }

  if (present[0] === 'url') {
    if (!isNonEmptyString(b.url)) return { mode: 'invalid', error: 'Missing or invalid URL.' };
    return { mode: 'url', url: b.url };
  }

  if (present[0] === 'text') {
    if (!isNonEmptyString(b.text)) {
      return { mode: 'invalid', error: "That doesn't look like a recipe. Check the text and try again." };
    }
    if (b.text.length > MAX_TEXT_CHARS) {
      return {
        mode: 'invalid',
        error: `That recipe is too long (limit ${MAX_TEXT_CHARS.toLocaleString()} characters). Try trimming it.`,
      };
    }
    return { mode: 'text', text: b.text };
  }

  // Photo
  if (!isNonEmptyString(b.imageBase64)) {
    return { mode: 'invalid', error: "We couldn't read that photo. Try taking it again." };
  }
  if (!isNonEmptyString(b.mediaType)) {
    return { mode: 'invalid', error: `Missing image type. Expected one of: ${VISION_MEDIA_TYPES.join(', ')}.` };
  }
  const mediaType = b.mediaType.trim().toLowerCase();
  if (!(PHOTO_MEDIA_TYPES as readonly string[]).includes(mediaType)) {
    return {
      mode: 'invalid',
      error: `That image format isn't supported. Use ${VISION_MEDIA_TYPES.join(', ')}.`,
    };
  }
  // HEIC passes the allowlist above but Claude vision cannot read it, so it is
  // rejected here with a message that names the fix rather than being sent on
  // to fail opaquely at the model. iOS shoots HEIC by default — the client
  // must transcode to JPEG before upload.
  if (!(VISION_MEDIA_TYPES as readonly string[]).includes(mediaType)) {
    return {
      mode: 'invalid',
      error: "That photo is in a format we can't read yet (HEIC). Save or export it as a JPEG and try again.",
    };
  }
  if (base64ByteLength(b.imageBase64) > MAX_PHOTO_BYTES) {
    return { mode: 'invalid', error: PHOTO_TOO_LARGE };
  }

  return { mode: 'photo', imageBase64: b.imageBase64, mediaType: mediaType as VisionMediaType };
}

let missingSecretWarned = false;
/** Once per worker, so a missing secret doesn't add a line to every import. */
function warnMissingSecretOnce(): void {
  if (missingSecretWarned) return;
  missingSecretWarned = true;
  log.warn(`${IP_HASH_SECRET_ENV} is not set; per-IP limit skipped`);
}

/**
 * Swaps the page's image URL for the image itself. The app saves the bytes on
 * the phone; nothing is stored on the server, and the source URL isn't sent
 * back (imageUrl is always null now).
 *
 * Best effort: `fetchImageForResponse` already returns null on every failure it
 * anticipates, but an unexpected throw must never fail an import whose recipe
 * already parsed. The image is decorative; the recipe is the product. With no
 * image the app shows its placeholder.
 */
async function withImage(recipe: ParsedRecipe): Promise<ParsedRecipe> {
  const sourceUrl = recipe.imageUrl;
  const out: ParsedRecipe = { ...recipe, imageUrl: null, imageBase64: null, imageMediaType: null };
  if (!sourceUrl) return out;
  try {
    const image = await fetchImageForResponse(sourceUrl);
    if (image) {
      out.imageBase64 = image.imageBase64;
      out.imageMediaType = image.imageMediaType;
      log.info('image attached', { bytes: Math.floor((image.imageBase64.length * 3) / 4) });
    }
  } catch (e) {
    log.warn('image step failed; returning recipe without image', errorFields(e));
  }
  return out;
}

function jsonResponse(body: ImportResponse, status: number, headers: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json' },
  });
}
