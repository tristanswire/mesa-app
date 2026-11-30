import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { describePrepItem, impliedPrepTasks, splitLeadingUnit } from '../prepLabel.ts';

const thaiCurry = [
  { amount: '1/2 cup', name: 'cherry tomatoes', prep: 'halved' },
  { amount: '1/3 cup', name: 'green onions', prep: 'sliced' },
  { amount: '4 cloves', name: 'garlic', prep: 'grated' },
  { amount: '1/2 cup', name: 'fresh Thai basil or basil', prep: 'chopped' },
  { amount: '4', name: 'strips bacon', prep: 'chopped' },
];

Deno.test('a unit stuck to the ingredient name comes off the label and joins the amount', () => {
  assertEquals(describePrepItem('Chop strips bacon', thaiCurry), {
    label: 'Chop bacon',
    amount: '4 strips',
  });
});

Deno.test('tasks pick up the amount of the ingredient they act on', () => {
  assertEquals(describePrepItem('Grate garlic', thaiCurry), { label: 'Grate garlic', amount: '4 cloves' });
  assertEquals(describePrepItem('Halve cherry tomatoes', thaiCurry).amount, '1/2 cup');
  assertEquals(describePrepItem('Slice green onions', thaiCurry).amount, '1/3 cup');
  assertEquals(describePrepItem('Chop fresh Thai basil or basil', thaiCurry).amount, '1/2 cup');
});

Deno.test('a unit already in the amount is not repeated', () => {
  assertEquals(
    describePrepItem('Mince cloves garlic', [{ amount: '4 cloves', name: 'garlic', prep: null }]),
    { label: 'Mince garlic', amount: '4 cloves' },
  );
});

Deno.test('labels with no matching ingredient keep their text and get no amount', () => {
  assertEquals(describePrepItem('Dice onion', thaiCurry), { label: 'Dice onion', amount: null });
});

Deno.test('preheat and temperature tasks pass through', () => {
  assertEquals(describePrepItem('Preheat oven to 425°F', thaiCurry), {
    label: 'Preheat oven to 425°F',
    amount: null,
  });
  assertEquals(describePrepItem('Bring butter to room temp', thaiCurry).amount, null);
});

Deno.test('splitLeadingUnit only strips known count words', () => {
  assertEquals(splitLeadingUnit('strips bacon'), { unit: 'strips', rest: 'bacon' });
  assertEquals(splitLeadingUnit('bacon'), { unit: null, rest: 'bacon' });
  assertEquals(splitLeadingUnit('green onions'), { unit: null, rest: 'green onions' });
});

Deno.test('implied tasks come from knife verbs leading an ingredient name', () => {
  const ingredients = [
    { amount: '2 cups', name: 'shredded carrots', prep: null },
    { amount: '1 tablespoon', name: 'grated ginger', prep: null },
    { amount: '1/4 cup', name: 'chopped fresh cilantro', prep: null },
    { amount: '4 cloves', name: 'garlic', prep: 'grated' },
    { amount: '1/3 cup', name: 'tamari or soy sauce', prep: null },
  ];
  assertEquals(impliedPrepTasks(ingredients, ['Grate garlic']), [
    'Shred carrots',
    'Grate ginger',
    'Chop cilantro',
  ]);
});

Deno.test('implied tasks skip what the stored list already covers', () => {
  const ingredients = [{ amount: '2 cups', name: 'shredded carrots', prep: null }];
  assertEquals(impliedPrepTasks(ingredients, ['Shred carrots']), []);
});
