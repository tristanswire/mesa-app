import { assert, assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { cleanLogText, errorFields, formatLogLine, hostOf, MAX_FIELD_CHARS } from '../log.ts';

// Placeholder values only: documentation IP ranges, example.com hosts, and a
// made-up UUID.
const DEVICE = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';

Deno.test('lines carry the prefix, the event and key=value fields', () => {
  assertEquals(
    formatLogLine('model call', { mode: 'photo', tokensIn: 1200, tokensOut: 340, costUsd: 0.0029 }),
    '[import-recipe] model call mode=photo tokensIn=1200 tokensOut=340 costUsd=0.0029',
  );
  assertEquals(formatLogLine('import', { mode: 'url', path: 'json-ld', ingredients: 9, steps: 6 }),
    '[import-recipe] import mode=url path=json-ld ingredients=9 steps=6');
  assertEquals(formatLogLine('x', { a: null, b: undefined, c: true }), '[import-recipe] x a=none c=true');
});

Deno.test('URLs are logged as their host only', () => {
  assertEquals(hostOf('https://Recipes.Example.com/pasta?ref=abc#top'), 'recipes.example.com');
  assertEquals(hostOf('not a url'), null);
  assertEquals(hostOf(null), null);
  assertEquals(
    formatLogLine('page fetch failed', { detail: 'error sending request for url (https://www.example.com/r/123?utm=x): timed out' }),
    '[import-recipe] page fetch failed detail=error sending request for url (www.example.com): timed out',
  );
  assertEquals(cleanLogText('see www.example.com/recipes/secret-pasta for more'), 'see www.example.com for more');
  assertEquals(cleanLogText('see example.com?q=secret now'), 'see example.com now');
  assertEquals(cleanLogText('mail cook@example.com today'), 'mail [email] today');
  // A URL passed straight in as a field still comes out as a host.
  assertEquals(formatLogLine('x', { url: 'https://example.org/a/b/c' }), '[import-recipe] x url=example.org');
});

Deno.test('IP addresses are stripped', () => {
  assertEquals(cleanLogText('from 203.0.113.7 via 198.51.100.2'), 'from [ip] via [ip]');
  assertEquals(cleanLogText('ip=2001:db8::1 blocked'), 'ip=[ip] blocked');
  assertEquals(cleanLogText('host fe80::1%eth0 is private'), 'host [ip] is private');
  assertEquals(formatLogLine('x', { ip: '203.0.113.7' }), '[import-recipe] x ip=[ip]');
  assertEquals(cleanLogText('http://192.0.2.10:8080/admin'), '[ip]');
});

Deno.test('device ids and other UUIDs are stripped', () => {
  assertEquals(cleanLogText(`device=${DEVICE}`), 'device=[id]');
  assertEquals(cleanLogText(DEVICE.toUpperCase()), '[id]');
  assertEquals(formatLogLine('rate limited', { reason: 'device_day', device: DEVICE }),
    '[import-recipe] rate limited reason=device_day device=[id]');
});

Deno.test('quoted text is stripped (JSON.parse and API errors quote their input)', () => {
  assertEquals(
    cleanLogText(`Unexpected token 'H', "Here is th"... is not valid JSON`),
    'Unexpected token [quoted], [quoted]... is not valid JSON',
  );
  // Apostrophes inside words are not quotes.
  assertEquals(cleanLogText("We couldn't read that photo, it's blurry"), "We couldn't read that photo, it's blurry");
});

Deno.test('long text is replaced by its length, never logged', () => {
  const reply = 'Preheat the oven. '.repeat(40);
  const line = formatLogLine('parse: no JSON in reply', { detail: reply });
  assert(!line.includes('Preheat'), line);
  assert(/detail=\[\d+ chars\]$/.test(line), line);
  assertEquals(cleanLogText('a'.repeat(MAX_FIELD_CHARS)), 'a'.repeat(MAX_FIELD_CHARS));
  assertEquals(cleanLogText('a'.repeat(MAX_FIELD_CHARS + 1)), `[${MAX_FIELD_CHARS + 1} chars]`);
});

Deno.test('the event label is cleaned too', () => {
  assertEquals(formatLogLine(`fetched https://example.com/p from 203.0.113.7`), '[import-recipe] fetched example.com from [ip]');
});

Deno.test('field keys are reduced to word characters', () => {
  assertEquals(formatLogLine('x', { 'a b=c': 1 }), '[import-recipe] x abc=1');
});

Deno.test('errors become their class plus a cleaned message', () => {
  const e = new TypeError(`fetch failed for https://example.com/secret from ${DEVICE}`);
  assertEquals(formatLogLine('page fetch failed', errorFields(e)),
    '[import-recipe] page fetch failed error=TypeError detail=fetch failed for example.com from [id]');
  assertEquals(errorFields('boom'), { error: 'string' });
});
