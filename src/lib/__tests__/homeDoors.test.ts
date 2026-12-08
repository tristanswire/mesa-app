import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { selectHomeDoors, type HomeRecipe } from '../homeDoors.ts';

const recipe = (id: string): HomeRecipe => ({ id, title: `Recipe ${id}`, duration: '20 min' });
// Newest-added first, as the live query orders them.
const library = [recipe('c'), recipe('b'), recipe('a')];

Deno.test('first run: no recipes, no doors to fill', () => {
  assertEquals(selectHomeDoors([], []), { lastCooked: null, tryNew: null, recipeCount: 0 });
});

Deno.test('nothing cooked: no Cook again, Try new is the newest recipe', () => {
  const result = selectHomeDoors(library, []);
  assertEquals(result.lastCooked, null);
  assertEquals(result.tryNew?.id, 'c');
  assertEquals(result.recipeCount, 3);
});

Deno.test('standard: Cook again is the latest cook, Try new the newest uncooked', () => {
  // Newest-completed first: 'a' was cooked last, 'c' before that.
  const result = selectHomeDoors(library, [{ recipeId: 'a' }, { recipeId: 'c' }]);
  assertEquals(result.lastCooked?.id, 'a');
  assertEquals(result.tryNew?.id, 'b');
});

Deno.test('everything cooked: Try new is hidden', () => {
  const result = selectHomeDoors(library, [{ recipeId: 'b' }, { recipeId: 'a' }, { recipeId: 'c' }]);
  assertEquals(result.lastCooked?.id, 'b');
  assertEquals(result.tryNew, null);
});

Deno.test('a cook whose recipe was deleted is skipped', () => {
  const result = selectHomeDoors(library, [{ recipeId: 'gone' }, { recipeId: 'c' }]);
  assertEquals(result.lastCooked?.id, 'c');
  assertEquals(result.tryNew?.id, 'b');
});

Deno.test('only orphaned cooks: falls back to the nothing-cooked state', () => {
  const result = selectHomeDoors(library, [{ recipeId: 'gone' }]);
  assertEquals(result.lastCooked, null);
  assertEquals(result.tryNew?.id, 'c');
});
