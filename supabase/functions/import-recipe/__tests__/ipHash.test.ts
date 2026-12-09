import { assert, assertEquals, assertNotEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { hashIp, IP_HASH_SECRET_ENV, ipKey } from '../ipHash.ts';

// Documentation-range addresses (RFC 5737 / RFC 3849), not real callers.
const IP = '203.0.113.7';
const SECRET = 'test-secret-not-a-real-one';

Deno.test('the secret is read from IP_HASH_SECRET', () => {
  assertEquals(IP_HASH_SECRET_ENV, 'IP_HASH_SECRET');
});

Deno.test('hashIp gives 64 lowercase hex chars', async () => {
  const hash = await hashIp(IP, SECRET);
  assert(/^[0-9a-f]{64}$/.test(hash), hash);
});

Deno.test('hashIp matches a known HMAC-SHA256 vector', async () => {
  // RFC 4231 test case 2: key "Jefe", data "what do ya want for nothing?".
  assertEquals(
    await hashIp('what do ya want for nothing?', 'Jefe'),
    '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843',
  );
});

Deno.test('the same IP gives the same hash, so the per-IP count works', async () => {
  assertEquals(await hashIp(IP, SECRET), await hashIp(IP, SECRET));
  assertEquals(await hashIp(` ${IP} `, SECRET), await hashIp(IP, SECRET));
  assertEquals(await hashIp('2001:DB8::1', SECRET), await hashIp('2001:db8::1', SECRET));
});

Deno.test('different IPs and different secrets give different hashes', async () => {
  assertNotEquals(await hashIp(IP, SECRET), await hashIp('203.0.113.8', SECRET));
  assertNotEquals(await hashIp(IP, SECRET), await hashIp(IP, 'another-secret'));
});

Deno.test('the hash never contains the IP', async () => {
  const hash = await hashIp(IP, SECRET);
  assert(!hash.includes(IP));
  assert(!hash.includes('.'));
});

Deno.test('ipKey skips the per-IP limit without a secret or an IP, never falling back to the raw IP', async () => {
  assertEquals(await ipKey(IP, undefined), null);
  assertEquals(await ipKey(IP, null), null);
  assertEquals(await ipKey(IP, ''), null);
  assertEquals(await ipKey(null, SECRET), null);
  assertEquals(await ipKey(IP, SECRET), await hashIp(IP, SECRET));
});
