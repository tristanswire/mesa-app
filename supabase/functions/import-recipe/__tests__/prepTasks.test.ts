import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { ingredientToPrepTask } from '../jsonld.ts';

Deno.test('prep field still drives the task', () => {
  assertEquals(ingredientToPrepTask('garlic', 'grated'), 'Grate garlic');
  assertEquals(ingredientToPrepTask('green onions', 'thinly sliced'), 'Slice green onions');
});

Deno.test('a knife verb leading the name becomes a task when there is no prep field', () => {
  assertEquals(ingredientToPrepTask('shredded carrots', null), 'Shred carrots');
  assertEquals(ingredientToPrepTask('grated ginger', null), 'Grate ginger');
  assertEquals(ingredientToPrepTask('chopped fresh cilantro', null), 'Chop cilantro');
  assertEquals(ingredientToPrepTask('finely minced shallot', null), 'Mince shallot');
});

Deno.test('names without a leading knife verb make no task', () => {
  assertEquals(ingredientToPrepTask('toasted sesame oil', null), null);
  assertEquals(ingredientToPrepTask('rice vinegar', null), null);
  assertEquals(ingredientToPrepTask('rice noodles', 'cooked'), null);
});
