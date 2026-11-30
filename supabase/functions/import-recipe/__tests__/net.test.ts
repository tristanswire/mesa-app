import { assert, assertEquals, assertFalse, assertRejects } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import {
  assertPublicUrl,
  isBlockedIp,
  parseIPv6,
  readCapped,
  type Resolver,
  safeFetch,
  SizeLimitError,
  UnsafeUrlError,
} from '../net.ts';

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Resolver backed by a fixed table; unknown hosts resolve to nothing. */
function resolverFrom(table: Record<string, string[]>): Resolver {
  return (host) => Promise.resolve(table[host] ?? []);
}

const PUBLIC_DNS = resolverFrom({
  'example.com': ['93.184.215.14'],
  'cdn.example.com': ['2606:4700::6810:84e5'],
  'a.example.com': ['93.184.215.14'],
  'b.example.com': ['93.184.215.15'],
  'c.example.com': ['93.184.215.16'],
  'd.example.com': ['93.184.215.17'],
  'internal.example.com': ['10.0.0.5'],
  'mixed.example.com': ['93.184.215.14', '192.168.1.10'],
  'v6local.example.com': ['fd12:3456::1'],
});

/** Fetch stub: each URL maps to a response factory; records every URL requested. */
function stubFetch(routes: Record<string, () => Response>) {
  const requested: string[] = [];
  const impl = ((input: string | URL | Request, init?: RequestInit) => {
    const url = input.toString();
    requested.push(url);
    assertEquals(init?.redirect, 'manual', 'safeFetch must never let fetch follow redirects itself');
    const route = routes[url];
    return Promise.resolve(route ? route() : new Response('not found', { status: 404 }));
  }) as typeof fetch;
  return { impl, requested };
}

const redirectTo = (location: string, status = 302) => () =>
  new Response(null, { status, headers: { location } });

// ── IP classification ────────────────────────────────────────────────────────

Deno.test('private, loopback, link-local and CGNAT IPv4 ranges are blocked', () => {
  for (const ip of [
    '127.0.0.1', '127.255.255.254', // loopback
    '10.0.0.1', '10.255.255.255', // 10/8
    '172.16.0.1', '172.31.255.255', // 172.16/12
    '192.168.0.1', '192.168.255.255', // 192.168/16
    '169.254.169.254', '169.254.0.1', // link-local + cloud metadata
    '100.64.0.1', '100.127.255.255', // CGNAT 100.64/10
    '0.0.0.0', '224.0.0.1', '255.255.255.255',
  ]) {
    assert(isBlockedIp(ip), `${ip} should be blocked`);
  }
});

Deno.test('range edges just outside the private blocks are allowed', () => {
  for (const ip of ['172.15.255.255', '172.32.0.0', '100.63.255.255', '100.128.0.0', '169.253.0.1', '8.8.8.8', '93.184.215.14']) {
    assertFalse(isBlockedIp(ip), `${ip} should be allowed`);
  }
});

Deno.test('loopback, ULA, link-local and IPv4-embedding IPv6 addresses are blocked', () => {
  for (const ip of [
    '::1', '::', 'fc00::1', 'fd12:3456::1', 'fe80::1', 'fe80::1%en0', 'febf::1',
    '::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:169.254.169.254', '::ffff:a9fe:a9fe',
    '64:ff9b::a00:1', // NAT64 of 10.0.0.1
    'ff02::1',
  ]) {
    assert(isBlockedIp(ip), `${ip} should be blocked`);
  }
});

Deno.test('public IPv6 is allowed', () => {
  for (const ip of ['2606:4700::6810:84e5', '2001:4860:4860::8888', '::ffff:8.8.8.8']) {
    assertFalse(isBlockedIp(ip), `${ip} should be allowed`);
  }
});

Deno.test('garbage is treated as blocked', () => {
  for (const ip of ['', 'localhost', '256.1.1.1', '1.2.3', '1::2::3', 'gggg::1']) {
    assert(isBlockedIp(ip), `${JSON.stringify(ip)} should be blocked`);
  }
});

Deno.test('parseIPv6 expands :: and dotted tails', () => {
  assertEquals(parseIPv6('::1'), [0, 0, 0, 0, 0, 0, 0, 1]);
  assertEquals(parseIPv6('::ffff:1.2.3.4'), [0, 0, 0, 0, 0, 0xffff, 0x0102, 0x0304]);
  assertEquals(parseIPv6('1:2:3:4:5:6:7:8'), [1, 2, 3, 4, 5, 6, 7, 8]);
  assertEquals(parseIPv6('1:2:3'), null);
});

// ── URL policy ────────────────────────────────────────────────────────────────

Deno.test('only http and https are allowed', async () => {
  for (const url of ['ftp://example.com/x', 'file:///etc/passwd', 'gopher://example.com', 'data:text/html,hi']) {
    await assertRejects(() => assertPublicUrl(url, PUBLIC_DNS), UnsafeUrlError);
  }
});

Deno.test('only ports 80 and 443 are allowed', async () => {
  await assertPublicUrl('http://example.com/', PUBLIC_DNS);
  await assertPublicUrl('https://example.com:443/', PUBLIC_DNS);
  await assertPublicUrl('http://example.com:80/', PUBLIC_DNS);
  await assertPublicUrl('http://example.com:443/', PUBLIC_DNS);
  for (const url of ['http://example.com:8080/', 'https://example.com:22/', 'http://example.com:6379/']) {
    await assertRejects(() => assertPublicUrl(url, PUBLIC_DNS), UnsafeUrlError);
  }
});

Deno.test('IP-literal hosts are checked directly, including odd spellings', async () => {
  for (const url of [
    'http://127.0.0.1/',
    'http://169.254.169.254/latest/meta-data/',
    'http://[::1]/',
    'http://[::ffff:127.0.0.1]/',
    'http://2130706433/', // 127.0.0.1 as a single decimal
    'http://0x7f.1/', // 127.0.0.1 in hex shorthand
    'http://10.1/',
  ]) {
    await assertRejects(() => assertPublicUrl(url, PUBLIC_DNS), UnsafeUrlError, undefined, url);
  }
  await assertPublicUrl('http://93.184.215.14/', PUBLIC_DNS);
});

Deno.test('hostnames resolving to private addresses are blocked', async () => {
  await assertRejects(() => assertPublicUrl('https://internal.example.com/', PUBLIC_DNS), UnsafeUrlError);
  await assertRejects(() => assertPublicUrl('https://v6local.example.com/', PUBLIC_DNS), UnsafeUrlError);
});

Deno.test('one private address among public ones is enough to block', async () => {
  await assertRejects(() => assertPublicUrl('https://mixed.example.com/', PUBLIC_DNS), UnsafeUrlError);
});

Deno.test('unresolvable hosts, localhost and credentials are blocked', async () => {
  await assertRejects(() => assertPublicUrl('https://nowhere.example.com/', PUBLIC_DNS), UnsafeUrlError);
  await assertRejects(() => assertPublicUrl('http://localhost/', PUBLIC_DNS), UnsafeUrlError);
  await assertRejects(() => assertPublicUrl('http://api.localhost/', PUBLIC_DNS), UnsafeUrlError);
  await assertRejects(() => assertPublicUrl('https://user:pw@example.com/', PUBLIC_DNS), UnsafeUrlError);
});

Deno.test('public hosts pass', async () => {
  await assertPublicUrl('https://example.com/recipe', PUBLIC_DNS);
  await assertPublicUrl('https://cdn.example.com/img.jpg', PUBLIC_DNS);
});

// ── Redirects ─────────────────────────────────────────────────────────────────

Deno.test('a redirect to a private address is refused before it is fetched', async () => {
  const { impl, requested } = stubFetch({
    'https://example.com/r': redirectTo('http://169.254.169.254/latest/meta-data/'),
  });
  await assertRejects(
    () => safeFetch('https://example.com/r', { fetchImpl: impl, resolve: PUBLIC_DNS }),
    UnsafeUrlError,
  );
  assertEquals(requested, ['https://example.com/r']);
});

Deno.test('a redirect to a host that resolves privately is refused', async () => {
  const { impl, requested } = stubFetch({
    'https://example.com/r': redirectTo('https://internal.example.com/admin', 301),
  });
  await assertRejects(
    () => safeFetch('https://example.com/r', { fetchImpl: impl, resolve: PUBLIC_DNS }),
    UnsafeUrlError,
  );
  assertEquals(requested, ['https://example.com/r']);
});

Deno.test('a redirect to a disallowed port or scheme is refused', async () => {
  for (const location of ['http://example.com:8080/', 'ftp://example.com/']) {
    const { impl } = stubFetch({ 'https://example.com/r': redirectTo(location, 307) });
    await assertRejects(
      () => safeFetch('https://example.com/r', { fetchImpl: impl, resolve: PUBLIC_DNS }),
      UnsafeUrlError,
    );
  }
});

Deno.test('up to 3 redirects are followed, relative Locations included', async () => {
  const { impl, requested } = stubFetch({
    'https://a.example.com/1': redirectTo('https://b.example.com/2'),
    'https://b.example.com/2': redirectTo('/3', 308),
    'https://b.example.com/3': redirectTo('https://c.example.com/4', 303),
    'https://c.example.com/4': () => new Response('<html>ok</html>'),
  });
  const { response, url } = await safeFetch('https://a.example.com/1', { fetchImpl: impl, resolve: PUBLIC_DNS });
  assertEquals(response.status, 200);
  assertEquals(url, 'https://c.example.com/4');
  assertEquals(await response.text(), '<html>ok</html>');
  assertEquals(requested.length, 4);
});

Deno.test('a 4th redirect is refused', async () => {
  const { impl, requested } = stubFetch({
    'https://a.example.com/1': redirectTo('https://b.example.com/2'),
    'https://b.example.com/2': redirectTo('https://c.example.com/3'),
    'https://c.example.com/3': redirectTo('https://d.example.com/4'),
    'https://d.example.com/4': redirectTo('https://example.com/5'),
    'https://example.com/5': () => new Response('never reached'),
  });
  await assertRejects(
    () => safeFetch('https://a.example.com/1', { fetchImpl: impl, resolve: PUBLIC_DNS }),
    UnsafeUrlError,
    'more than 3 redirects',
  );
  assertEquals(requested.length, 4);
});

Deno.test('a redirect without Location is refused', async () => {
  const { impl } = stubFetch({ 'https://example.com/r': () => new Response(null, { status: 302 }) });
  await assertRejects(
    () => safeFetch('https://example.com/r', { fetchImpl: impl, resolve: PUBLIC_DNS }),
    UnsafeUrlError,
  );
});

Deno.test('non-redirect error statuses are returned, not thrown', async () => {
  const { impl } = stubFetch({});
  const { response } = await safeFetch('https://example.com/missing', { fetchImpl: impl, resolve: PUBLIC_DNS });
  assertEquals(response.status, 404);
  await response.body?.cancel();
});

// ── Capped reads ──────────────────────────────────────────────────────────────

/**
 * An endless stream of `chunkSize`-byte chunks that counts how many were
 * pulled — proves a capped read stops early instead of draining the source.
 */
function endlessStream(chunkSize: number) {
  const stats = { pulled: 0, cancelled: false };
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      stats.pulled++;
      controller.enqueue(new Uint8Array(chunkSize).fill(0x61));
    },
    cancel() {
      stats.cancelled = true;
    },
  });
  return { stream, stats };
}

Deno.test('truncate mode stops at the cap and cancels the stream', async () => {
  const { stream, stats } = endlessStream(1024 * 1024);
  const cap = 3 * 1024 * 1024;
  const { bytes, truncated } = await readCapped(stream, cap, 'truncate');
  assertEquals(bytes.byteLength, cap);
  assert(truncated);
  assert(stats.cancelled);
  assert(stats.pulled <= 6, `pulled ${stats.pulled} chunks for a 3-chunk cap`);
});

Deno.test('truncate mode cuts mid-chunk to exactly the cap', async () => {
  const { stream } = endlessStream(700);
  const { bytes, truncated } = await readCapped(stream, 1000, 'truncate');
  assertEquals(bytes.byteLength, 1000);
  assert(truncated);
});

Deno.test('reject mode throws once the cap is crossed and cancels the stream', async () => {
  const { stream, stats } = endlessStream(1024 * 1024);
  await assertRejects(() => readCapped(stream, 5 * 1024 * 1024, 'reject'), SizeLimitError);
  assert(stats.cancelled);
  assert(stats.pulled <= 8, `pulled ${stats.pulled} chunks for a 5-chunk cap`);
});

Deno.test('a body exactly at the cap is accepted whole', async () => {
  const body = new Response(new Uint8Array(1000)).body;
  const { bytes, truncated } = await readCapped(body, 1000, 'reject');
  assertEquals(bytes.byteLength, 1000);
  assertFalse(truncated);
});

Deno.test('a null body reads as empty', async () => {
  const { bytes } = await readCapped(null, 10, 'reject');
  assertEquals(bytes.byteLength, 0);
});
