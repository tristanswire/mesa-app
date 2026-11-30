import { assert, assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { downloadImage, MAX_IMAGE_BYTES } from '../imageDownload.ts';
import { extensionFor, normalizeContentType, sniffImageType, validateImage } from '../imageType.ts';
import type { Resolver } from '../net.ts';

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);
const WEBP = new TextEncoder().encode('RIFF\x24\x00\x00\x00WEBPVP8 ');
const GIF = new TextEncoder().encode('GIF89a\x01\x00\x01\x00');
const SVG = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
const HTML = new TextEncoder().encode('<!doctype html><html></html>');

// ── Magic bytes ───────────────────────────────────────────────────────────────

Deno.test('JPEG, PNG and WebP are recognized by their signatures', () => {
  assertEquals(sniffImageType(JPEG), 'image/jpeg');
  assertEquals(sniffImageType(PNG), 'image/png');
  assertEquals(sniffImageType(WEBP), 'image/webp');
});

Deno.test('SVG, GIF, HTML, RIFF-non-WebP, empty and truncated bytes are not recognized', () => {
  assertEquals(sniffImageType(SVG), null);
  assertEquals(sniffImageType(GIF), null);
  assertEquals(sniffImageType(HTML), null);
  assertEquals(sniffImageType(new TextEncoder().encode('RIFF\x24\x00\x00\x00WAVEfmt ')), null);
  assertEquals(sniffImageType(new Uint8Array(0)), null);
  assertEquals(sniffImageType(new Uint8Array([0xff, 0xd8])), null);
});

// ── Header + bytes ────────────────────────────────────────────────────────────

Deno.test('content-type parameters and case are normalized', () => {
  assertEquals(normalizeContentType('Image/PNG; charset=binary'), 'image/png');
  assertEquals(normalizeContentType(null), null);
  assertEquals(normalizeContentType(''), null);
});

Deno.test('an allowed header with matching bytes is accepted', () => {
  assertEquals(validateImage('image/jpeg', JPEG), 'image/jpeg');
  assertEquals(validateImage('image/png', PNG), 'image/png');
  assertEquals(validateImage('image/webp', WEBP), 'image/webp');
});

Deno.test('SVG is rejected whether by header or by bytes', () => {
  assertEquals(validateImage('image/svg+xml', SVG), null);
  assertEquals(validateImage('image/svg+xml', JPEG), null);
  assertEquals(validateImage('image/jpeg', SVG), null);
});

Deno.test('a lying header does not get non-image bytes through', () => {
  assertEquals(validateImage('image/png', HTML), null);
  assertEquals(validateImage('image/jpeg', GIF), null);
});

Deno.test('other or missing content types are rejected even with valid bytes', () => {
  assertEquals(validateImage('image/gif', GIF), null);
  assertEquals(validateImage('application/octet-stream', JPEG), null);
  assertEquals(validateImage('text/html', JPEG), null);
  assertEquals(validateImage(null, JPEG), null);
});

Deno.test('when header and bytes disagree on an allowed type, the bytes win', () => {
  assertEquals(validateImage('image/jpeg', WEBP), 'image/webp');
  assertEquals(extensionFor('image/webp'), 'webp');
  assertEquals(extensionFor('image/jpeg'), 'jpg');
  assertEquals(extensionFor('image/png'), 'png');
});

// ── downloadImage end to end (stubbed network) ───────────────────────────────

const DNS: Resolver = (host) =>
  Promise.resolve(({ 'img.example.com': ['93.184.215.14'], 'meta.example.com': ['169.254.169.254'] } as Record<string, string[]>)[host] ?? []);

function fetchReturning(make: () => Response) {
  return ((_input: string | URL | Request) => Promise.resolve(make())) as typeof fetch;
}

Deno.test('downloadImage returns a valid image', async () => {
  const result = await downloadImage('https://img.example.com/a.jpg', {
    resolve: DNS,
    fetchImpl: fetchReturning(() => new Response(JPEG, { headers: { 'content-type': 'image/jpeg' } })),
  });
  assertEquals(result?.type, 'image/jpeg');
  assertEquals(result?.bytes.byteLength, JPEG.byteLength);
});

Deno.test('downloadImage rejects SVG', async () => {
  const result = await downloadImage('https://img.example.com/a.svg', {
    resolve: DNS,
    fetchImpl: fetchReturning(() => new Response(SVG, { headers: { 'content-type': 'image/svg+xml' } })),
  });
  assertEquals(result, null);
});

Deno.test('downloadImage stops streaming an oversized image at 5 MB', async () => {
  let pulled = 0;
  let cancelled = false;
  const result = await downloadImage('https://img.example.com/huge.jpg', {
    resolve: DNS,
    fetchImpl: fetchReturning(() =>
      new Response(
        new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(JPEG);
          },
          pull(controller) {
            pulled++;
            controller.enqueue(new Uint8Array(1024 * 1024));
          },
          cancel() {
            cancelled = true;
          },
        }),
        { headers: { 'content-type': 'image/jpeg' } }, // no Content-Length
      )
    ),
  });
  assertEquals(result, null);
  assert(cancelled, 'stream should be cancelled once over the cap');
  assert(pulled <= MAX_IMAGE_BYTES / (1024 * 1024) + 2, `pulled ${pulled} MB for a 5 MB cap`);
});

Deno.test('downloadImage rejects a declared Content-Length over 5 MB without reading', async () => {
  let pulled = 0;
  const result = await downloadImage('https://img.example.com/huge.jpg', {
    resolve: DNS,
    fetchImpl: fetchReturning(() =>
      new Response(
        new ReadableStream<Uint8Array>({
          pull(controller) {
            pulled++;
            controller.enqueue(JPEG);
          },
        }),
        { headers: { 'content-type': 'image/jpeg', 'content-length': String(MAX_IMAGE_BYTES + 1) } },
      )
    ),
  });
  assertEquals(result, null);
  assert(pulled <= 1);
});

Deno.test('downloadImage refuses a private target without fetching it', async () => {
  let fetched = false;
  const result = await downloadImage('https://meta.example.com/latest/meta-data/', {
    resolve: DNS,
    fetchImpl: ((_: string | URL | Request) => {
      fetched = true;
      return Promise.resolve(new Response(JPEG, { headers: { 'content-type': 'image/jpeg' } }));
    }) as typeof fetch,
  });
  assertEquals(result, null);
  assertEquals(fetched, false);
});
