import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import {
  countChecked,
  parseStoredChecks,
  prepTaskParts,
  prepWaitMinutes,
  serializeChecks,
  servingOptions,
  toggleCheck,
} from '../cookFlow.ts';

Deno.test('servings options are 0.5x, 1x and 1.5x the yield', () => {
  assertEquals(servingOptions(4), [
    { scale: 0.5, servings: 2 },
    { scale: 1, servings: 4 },
    { scale: 1.5, servings: 6 },
  ]);
  assertEquals(servingOptions(3).map((o) => o.servings), [1.5, 3, 4.5]);
});

Deno.test('no yield gives null servings (labels fall back to ½x / 1x / 1.5x)', () => {
  assertEquals(servingOptions(0).map((o) => o.servings), [null, null, null]);
  assertEquals(servingOptions(null).map((o) => o.servings), [null, null, null]);
  assertEquals(servingOptions(-2).map((o) => o.scale), [0.5, 1, 1.5]);
});

Deno.test('wait minutes read common duration forms', () => {
  assertEquals(prepWaitMinutes('15 min'), 15);
  assertEquals(prepWaitMinutes('30 minutes'), 30);
  assertEquals(prepWaitMinutes('1 hr'), 60);
  assertEquals(prepWaitMinutes('1 hour 30 min'), 90);
  assertEquals(prepWaitMinutes('PT20M'), 20);
  assertEquals(prepWaitMinutes('PT1H15M'), 75);
  assertEquals(prepWaitMinutes('10'), 10);
});

Deno.test('wait minutes are null without a usable time', () => {
  assertEquals(prepWaitMinutes(null), null);
  assertEquals(prepWaitMinutes(''), null);
  assertEquals(prepWaitMinutes('overnight'), null);
  assertEquals(prepWaitMinutes('0 min'), null);
});

Deno.test('a task amount sits after the verb', () => {
  assertEquals(prepTaskParts('Grate garlic', '2 cloves'), [
    { text: 'Grate ', amount: false },
    { text: '2 cloves', amount: true },
    { text: ' garlic', amount: false },
  ]);
});

Deno.test('a task without an amount is one plain run', () => {
  assertEquals(prepTaskParts('Preheat oven to 425°F', null), [
    { text: 'Preheat oven to 425°F', amount: false },
  ]);
  assertEquals(prepTaskParts('Mince', '1 tbsp'), [
    { text: 'Mince ', amount: false },
    { text: '1 tbsp', amount: true },
  ]);
});

Deno.test('stored checks round-trip and ignore bad data', () => {
  assertEquals(parseStoredChecks(serializeChecks({ b: true, a: true, c: false })), { a: true, b: true });
  assertEquals(parseStoredChecks(null), null);
  assertEquals(parseStoredChecks('not json'), null);
  assertEquals(parseStoredChecks('{"a":true}'), null);
  assertEquals(parseStoredChecks('["a", 3, ""]'), { a: true });
  assertEquals(parseStoredChecks('[]'), {});
});

Deno.test('toggling and counting checks', () => {
  const once = toggleCheck({}, 'a');
  assertEquals(once, { a: true });
  assertEquals(toggleCheck(once, 'a'), {});
  assertEquals(countChecked({ a: true, gone: true }, ['a', 'b']), 1);
});
