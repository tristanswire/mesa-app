import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { normalizeCategory, resolveCategory } from '../categories.ts';

Deno.test('stored category wins over the legacy tag', () => {
  assertEquals(resolveCategory('dinner', 'Dessert'), 'dinner');
});

Deno.test('legacy tag fills in when no category is stored', () => {
  assertEquals(resolveCategory(null, 'Dessert'), 'dessert');
  assertEquals(resolveCategory(null, 'Breakfast'), 'breakfast');
  assertEquals(resolveCategory(null, 'Side'), 'side');
});

Deno.test('plural legacy tags resolve', () => {
  assertEquals(resolveCategory(null, 'Sides'), 'side');
  assertEquals(resolveCategory(null, 'Desserts'), 'dessert');
});

Deno.test('a non-category tag leaves the recipe uncategorized', () => {
  assertEquals(resolveCategory(null, 'Weeknight'), null);
  assertEquals(resolveCategory(null, 'Slow-cooker'), null);
  assertEquals(resolveCategory(null, null), null);
});

Deno.test('normalize trims and lowercases', () => {
  assertEquals(normalizeCategory(' Dinner '), 'dinner');
  assertEquals(normalizeCategory('BREAKFAST'), 'breakfast');
  assertEquals(normalizeCategory('brunch'), null);
});
