import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import {
  classifyLinkFailure,
  isValidRecipeLink,
  LINK_FAILURE_COPY,
  serverErrorMessage,
} from '../importErrors.ts';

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

// ── Link failures ─────────────────────────────────────────────────────────

Deno.test('a page the service could not load is unreachable', () => {
  assertEquals(
    classifyLinkFailure(
      "We couldn't load that page. Check the link and try again, or paste the recipe text into manual entry.",
    ),
    'page_unreachable',
  );
  assertEquals(classifyLinkFailure('We couldn’t load that page.'), 'page_unreachable');
});

Deno.test('the service rejecting the address is an invalid link', () => {
  assertEquals(classifyLinkFailure("That doesn't look like a valid URL."), 'invalid_link');
  assertEquals(classifyLinkFailure('Missing or invalid URL.'), 'invalid_link');
});

Deno.test('anything else from a link is no recipe', () => {
  assertEquals(classifyLinkFailure('Could not parse the recipe.'), 'no_recipe');
  assertEquals(classifyLinkFailure("That page doesn't seem to have a recipe."), 'no_recipe');
  assertEquals(classifyLinkFailure(''), 'no_recipe');
});

Deno.test('link failure copy matches the spec', () => {
  assertEquals(LINK_FAILURE_COPY.no_recipe.title, 'No recipe found.');
  assertEquals(LINK_FAILURE_COPY.page_unreachable.title, "Couldn't open that page.");
  assertEquals(
    LINK_FAILURE_COPY.page_unreachable.body,
    "The site didn't load for Mesa. Check the link, or try a photo or the pasted text.",
  );
  assertEquals(LINK_FAILURE_COPY.invalid_link.title, "That link doesn't look right.");
  assertEquals(LINK_FAILURE_COPY.invalid_link.body, 'Check the link and try again.');
});

Deno.test('ordinary recipe links are valid', () => {
  for (const link of [
    'https://www.example.com/recipes/garlic-chicken',
    'http://example.com',
    'HTTPS://Example.COM/a?b=c#d',
    'example.com/recipe',
    'cooking.nytimes.com/recipes/1017937',
    'sub.domain.co.uk',
    'example.com:8080/x',
    'example.com.',
    'xn--bcher-kva.example',
    '  https://example.com/x  ',
  ]) {
    assertEquals(isValidRecipeLink(link), true, link);
  }
});

Deno.test('malformed or non-web links are not valid', () => {
  for (const link of [
    '',
    '   ',
    'hello',
    'garlic chicken',
    'https://example.com/a b',
    'example',
    'https://localhost/recipe',
    'example.c',
    'example.123',
    'ftp://example.com/file',
    'javascript:alert(1)',
    'mailto:me@example.com',
    'https://user:pass@example.com',
    'https://-bad.com',
    'https://bad-.com',
    'https://exa_mple.com',
    'https://example..com',
    'https://.com',
    'https://example.com:0',
    'https://example.com:99999',
    'https://example.com:',
    'https://',
    'example.com' + '/x'.repeat(1001),
  ]) {
    assertEquals(isValidRecipeLink(link), false, link);
  }
});
