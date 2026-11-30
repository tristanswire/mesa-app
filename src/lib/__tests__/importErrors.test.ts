import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { serverErrorMessage } from '../importErrors.ts';

Deno.test('400, 413, 429 and 503 return the server error text', () => {
  for (const status of [400, 413, 429, 503]) {
    assertEquals(
      serverErrorMessage(status, { success: false, error: 'Try again later.' }),
      'Try again later.',
    );
  }
});

Deno.test('other statuses fall back to the generic message', () => {
  for (const status of [401, 404, 405, 500, 502, 504]) {
    assertEquals(serverErrorMessage(status, { success: false, error: 'Nope.' }), null);
  }
});

Deno.test('an unreadable or empty body falls back', () => {
  assertEquals(serverErrorMessage(429, null), null);
  assertEquals(serverErrorMessage(429, 'plain text'), null);
  assertEquals(serverErrorMessage(429, {}), null);
  assertEquals(serverErrorMessage(429, { error: 42 }), null);
  assertEquals(serverErrorMessage(429, { error: '   ' }), null);
});

Deno.test('the message is trimmed', () => {
  assertEquals(serverErrorMessage(413, { error: '  Too big.  ' }), 'Too big.');
});
