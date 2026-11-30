import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { sourceUrlKey } from '../sourceUrl.ts';

Deno.test('the same page with cosmetic differences gets one key', () => {
  const key = sourceUrlKey('https://www.bonappetit.com/recipe/bas-best-chocolate-chip-cookies');
  assertEquals(sourceUrlKey('http://bonappetit.com/recipe/bas-best-chocolate-chip-cookies/'), key);
  assertEquals(sourceUrlKey('bonappetit.com/recipe/bas-best-chocolate-chip-cookies'), key);
  assertEquals(
    sourceUrlKey('https://www.BonAppetit.com/recipe/bas-best-chocolate-chip-cookies#recipe'),
    key,
  );
  assertEquals(
    sourceUrlKey('https://www.bonappetit.com/recipe/bas-best-chocolate-chip-cookies?utm_source=ig&fbclid=x'),
    key,
  );
});

Deno.test('meaningful query params still distinguish pages', () => {
  const a = sourceUrlKey('https://example.com/recipe?id=1');
  const b = sourceUrlKey('https://example.com/recipe?id=2');
  assertEquals(a === b, false);
});

Deno.test('different paths are different recipes', () => {
  assertEquals(
    sourceUrlKey('https://example.com/a') === sourceUrlKey('https://example.com/b'),
    false,
  );
});

Deno.test('non-URLs give null', () => {
  assertEquals(sourceUrlKey(''), null);
  assertEquals(sourceUrlKey(null), null);
  assertEquals(sourceUrlKey('not a url'), null);
});
