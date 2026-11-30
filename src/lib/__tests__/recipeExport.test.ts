import { assertEquals, assertStringIncludes } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import {
  buildRecipesMarkdown,
  exportFileName,
  ingredientText,
  localDateStamp,
  stepPlainText,
  type ExportRecipe,
  type ExportStep,
} from '../recipeExport.ts';

const exportedAt = new Date(2026, 10, 30, 18, 5);

const piccataSteps: ExportStep[] = [
  {
    segments: [
      { type: 'text', content: 'Heat ' },
      { type: 'ingredient', ingredientId: 'oil' },
      { type: 'text', content: ' in a skillet over medium heat for ' },
      { type: 'timer', timerId: 't1' },
      { type: 'text', content: '.' },
    ],
    ingredients: [{ id: 'oil', display: '2 tbsp olive oil' }],
    timers: [{ id: 't1', label: '2 min' }],
  },
  {
    segments: [{ type: 'text', content: 'Add the chicken\nand cook until golden.' }],
    ingredients: [],
    timers: [],
  },
];

const piccata: ExportRecipe = {
  title: 'Chicken Piccata',
  sourceUrl: 'https://example.com/piccata',
  duration: '35 min',
  servings: 4,
  category: 'Dinner',
  ingredients: [
    { amount: '2 tbsp', name: 'olive oil', prep: null },
    { amount: '1 lb', name: 'chicken breast', prep: 'sliced thin' },
  ],
  steps: piccataSteps,
  lastCookNotes: 'Needed more lemon.\nSkip the capers next time.',
};

Deno.test('file name is mesa-recipes-YYYY-MM-DD.md in local time', () => {
  assertEquals(exportFileName(new Date(2026, 10, 30, 23, 59)), 'mesa-recipes-2026-11-30.md');
  assertEquals(exportFileName(new Date(2027, 0, 5, 0, 1)), 'mesa-recipes-2027-01-05.md');
  assertEquals(localDateStamp(new Date(2026, 2, 9)), '2026-03-09');
});

Deno.test('ingredient text reads like Recipe Detail: amount name, prep', () => {
  assertEquals(ingredientText({ amount: '1 lb', name: 'chicken', prep: 'sliced' }), '1 lb chicken, sliced');
  assertEquals(ingredientText({ amount: '', name: 'salt', prep: null }), 'salt');
  assertEquals(ingredientText({ amount: ' 2 ', name: ' eggs ', prep: '  ' }), '2 eggs');
});

Deno.test('step text spells out ingredient and timer chips inline', () => {
  assertEquals(
    stepPlainText(piccataSteps[0]),
    'Heat 2 tbsp olive oil in a skillet over medium heat for 2 min.',
  );
});

Deno.test('step text collapses newlines and a chip with no target adds nothing', () => {
  assertEquals(stepPlainText(piccataSteps[1]), 'Add the chicken and cook until golden.');
  assertEquals(
    stepPlainText({
      segments: [
        { type: 'text', content: 'Add ' },
        { type: 'ingredient', ingredientId: 'gone' },
        { type: 'text', content: 'salt.' },
      ],
      ingredients: [],
      timers: [],
    }),
    'Add salt.',
  );
});

Deno.test('a full recipe renders every section in order', () => {
  const md = buildRecipesMarkdown([piccata], exportedAt);
  assertEquals(
    md,
    [
      '# Mesa recipes',
      '',
      'Exported 2026-11-30 · 1 recipe',
      '',
      '---',
      '',
      '## Chicken Piccata',
      '',
      '- Source: https://example.com/piccata',
      '- Time: 35 min',
      '- Servings: 4',
      '- Category: Dinner',
      '',
      '### Ingredients',
      '',
      '- 2 tbsp olive oil',
      '- 1 lb chicken breast, sliced thin',
      '',
      '### Steps',
      '',
      '1. Heat 2 tbsp olive oil in a skillet over medium heat for 2 min.',
      '2. Add the chicken and cook until golden.',
      '',
      '### Notes from your last cook',
      '',
      '> Needed more lemon.',
      '> Skip the capers next time.',
      '',
    ].join('\n'),
  );
});

Deno.test('optional fields are left out rather than printed empty', () => {
  const md = buildRecipesMarkdown(
    [{ ...piccata, sourceUrl: null, category: null, lastCookNotes: null }],
    exportedAt,
  );
  assertEquals(md.includes('Source:'), false);
  assertEquals(md.includes('Category:'), false);
  assertEquals(md.includes('Notes from your last cook'), false);
  assertStringIncludes(md, '- Time: 35 min');
  assertStringIncludes(md, '- Servings: 4');
});

Deno.test('blank notes are treated as no notes', () => {
  const md = buildRecipesMarkdown([{ ...piccata, lastCookNotes: '  \n ' }], exportedAt);
  assertEquals(md.includes('Notes from your last cook'), false);
});

Deno.test('notes cannot turn into headings or lists', () => {
  const md = buildRecipesMarkdown(
    [{ ...piccata, lastCookNotes: '# Great\n\n1. Do it again' }],
    exportedAt,
  );
  assertStringIncludes(md, '> # Great\n>\n> 1. Do it again\n');
});

Deno.test('a recipe with no steps or ingredients says so', () => {
  const md = buildRecipesMarkdown([{ ...piccata, ingredients: [], steps: [], lastCookNotes: null }], exportedAt);
  assertStringIncludes(md, '_No ingredients saved._');
  assertStringIncludes(md, '_No steps saved._');
});

Deno.test('steps are numbered from 1, skipping empty ones without a gap', () => {
  const empty: ExportStep = { segments: [], ingredients: [], timers: [] };
  const md = buildRecipesMarkdown(
    [{ ...piccata, steps: [piccataSteps[0], empty, piccataSteps[1]], lastCookNotes: null }],
    exportedAt,
  );
  assertStringIncludes(md, '1. Heat');
  assertStringIncludes(md, '2. Add the chicken');
  assertEquals(md.includes('3. '), false);
});

Deno.test('several recipes are separated by rules and counted in the header', () => {
  const second: ExportRecipe = { ...piccata, title: 'Lemon Cake', lastCookNotes: null };
  const md = buildRecipesMarkdown([piccata, second], exportedAt);
  assertStringIncludes(md, 'Exported 2026-11-30 · 2 recipes');
  assertEquals(md.split('\n---\n').length, 3);
  assertEquals(md.indexOf('## Chicken Piccata') < md.indexOf('## Lemon Cake'), true);
});

Deno.test('titles stay on one line and an empty one gets a placeholder', () => {
  const md = buildRecipesMarkdown(
    [{ ...piccata, title: 'Soup\nof the day' }, { ...piccata, title: '   ' }],
    exportedAt,
  );
  assertStringIncludes(md, '## Soup of the day');
  assertStringIncludes(md, '## Untitled recipe');
});

Deno.test('the document ends with exactly one newline', () => {
  const md = buildRecipesMarkdown([piccata], exportedAt);
  assertEquals(md.endsWith('\n'), true);
  assertEquals(md.endsWith('\n\n'), false);
});

Deno.test('an empty library still yields a valid document', () => {
  assertEquals(
    buildRecipesMarkdown([], exportedAt),
    '# Mesa recipes\n\nExported 2026-11-30 · 0 recipes\n\n',
  );
});
