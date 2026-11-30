import { assert, assertEquals, assertFalse } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import {
  ALLOWED_ORIGINS,
  clientIp,
  corsHeadersFor,
  MAX_REQUEST_BYTES,
  parseDeviceId,
  readJsonBody,
} from '../http.ts';

const DEVICE = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';

function post(body: BodyInit | null, headers: Record<string, string> = {}) {
  return new Request('https://fn.example/import-recipe', { method: 'POST', body, headers });
}

// ── Request size ──────────────────────────────────────────────────────────────

Deno.test('MAX_REQUEST_BYTES is 7 MB', () => {
  assertEquals(MAX_REQUEST_BYTES, 7 * 1024 * 1024);
});

Deno.test('a declared Content-Length over 7 MB is rejected without reading the body', async () => {
  let pulled = 0;
  // highWaterMark 0: the stream only pulls when someone reads, so `pulled`
  // counts real reads rather than the stream pre-filling its queue.
  const body = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        pulled++;
        controller.enqueue(new TextEncoder().encode('{}'));
        controller.close();
      },
    },
    { highWaterMark: 0 },
  );
  const req = post(body, { 'content-length': String(MAX_REQUEST_BYTES + 1) });
  assertEquals(await readJsonBody(req), { ok: false, reason: 'too_large' });
  assertEquals(pulled, 0);
});

Deno.test('an undeclared body over 7 MB is cut off mid-stream', async () => {
  let pulled = 0;
  const chunk = new Uint8Array(1024 * 1024).fill(0x20);
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      pulled++;
      controller.enqueue(chunk);
    }, // never closes
  });
  const req = post(body);
  assertEquals(req.headers.get('content-length'), null);
  assertEquals(await readJsonBody(req), { ok: false, reason: 'too_large' });
  assert(pulled <= 10, `pulled ${pulled} MB for a 7 MB cap`);
});

Deno.test('a Content-Length that understates the body still hits the read cap', async () => {
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      controller.enqueue(new Uint8Array(1024 * 1024).fill(0x20));
    },
  });
  const req = post(body, { 'content-length': '10' });
  assertEquals(await readJsonBody(req, 2 * 1024 * 1024), { ok: false, reason: 'too_large' });
});

Deno.test('a normal JSON body parses', async () => {
  const result = await readJsonBody(post(JSON.stringify({ url: 'https://example.com' })));
  assertEquals(result, { ok: true, body: { url: 'https://example.com' } });
});

Deno.test('a body just under the cap is accepted', async () => {
  const text = JSON.stringify({ text: 'a'.repeat(1000) });
  const result = await readJsonBody(post(text), text.length);
  assert(result.ok);
});

Deno.test('malformed JSON is reported as invalid, not too large', async () => {
  assertEquals(await readJsonBody(post('{nope')), { ok: false, reason: 'invalid_json' });
});

// ── Device header ─────────────────────────────────────────────────────────────

Deno.test('a UUID device header is accepted and lowercased', () => {
  assertEquals(parseDeviceId(new Headers({ 'x-mesa-device': DEVICE })), DEVICE);
  assertEquals(parseDeviceId(new Headers({ 'x-mesa-device': ` ${DEVICE.toUpperCase()} ` })), DEVICE);
});

Deno.test('a missing or malformed device header is rejected', () => {
  for (const value of [null, '', 'abc', `${DEVICE}x`, DEVICE.replace(/-/g, ''), "' or 1=1 --"]) {
    const headers = new Headers();
    if (value !== null) headers.set('x-mesa-device', value);
    assertEquals(parseDeviceId(headers), null, `accepted ${JSON.stringify(value)}`);
  }
});

// ── Client IP ─────────────────────────────────────────────────────────────────

Deno.test('client IP is the first X-Forwarded-For entry', () => {
  assertEquals(clientIp(new Headers({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1' })), '203.0.113.7');
  assertEquals(clientIp(new Headers({ 'x-forwarded-for': '2001:db8::1' })), '2001:db8::1');
});

Deno.test('client IP falls back to X-Real-IP, else null', () => {
  assertEquals(clientIp(new Headers({ 'x-real-ip': '198.51.100.4' })), '198.51.100.4');
  assertEquals(clientIp(new Headers()), null);
  assertEquals(clientIp(new Headers({ 'x-forwarded-for': 'garbage' })), null);
  assertEquals(clientIp(new Headers({ 'x-forwarded-for': '10.0.0.1' })), null);
});

// ── CORS ──────────────────────────────────────────────────────────────────────

Deno.test('no Access-Control-Allow-Origin for the native app (no Origin) or other sites', () => {
  for (const origin of [null, 'https://evil.example', 'http://mesa-marketing-one.vercel.app', 'null']) {
    const headers = corsHeadersFor(origin);
    assertFalse('Access-Control-Allow-Origin' in headers, `allowed ${origin}`);
    assertEquals(headers.Vary, 'Origin');
  }
});

Deno.test('the marketing site gets its own origin echoed back, never a wildcard', () => {
  const origin = ALLOWED_ORIGINS[0];
  const headers = corsHeadersFor(origin);
  assertEquals(headers['Access-Control-Allow-Origin'], origin);
  assert(headers['Access-Control-Allow-Headers'].includes('x-mesa-device'));
});
