// Pure (no app imports) so the Deno tests in __tests__ can load it directly.

/**
 * Count words an importer can leave stuck to the front of an ingredient name
 * when its unit list doesn't know them ("4 strips bacon" → amount "4", name
 * "strips bacon"). They read as part of the amount, not the ingredient.
 */
const LEADING_UNITS = new Set([
  'strip', 'strips', 'clove', 'cloves', 'sprig', 'sprigs', 'stalk', 'stalks',
  'slice', 'slices', 'piece', 'pieces', 'head', 'heads', 'bunch', 'bunches',
  'can', 'cans', 'stick', 'sticks', 'cup', 'cups', 'tablespoon', 'tablespoons',
  'tbsp', 'teaspoon', 'teaspoons', 'tsp', 'pound', 'pounds', 'lb', 'lbs',
  'ounce', 'ounces', 'oz', 'gram', 'grams', 'g', 'large', 'medium', 'small',
  'handful', 'handfuls', 'pinch', 'dash', 'knob', 'fillet', 'fillets',
]);

// Descriptors that make a prep label longer without telling you what to grab.
const DESCRIPTORS = /^(fresh|freshly|finely|roughly|coarsely|thinly|large|small|medium|whole|raw|ripe|boneless|skinless)\s+/;

export type PrepIngredient = { amount: string; name: string; prep: string | null };

/** Split "strips bacon" into a unit ("strips") and the ingredient ("bacon"). */
export function splitLeadingUnit(name: string): { unit: string | null; rest: string } {
  const words = name.trim().split(/\s+/);
  if (words.length > 1 && LEADING_UNITS.has(words[0].toLowerCase())) {
    return { unit: words[0], rest: words.slice(1).join(' ') };
  }
  return { unit: null, rest: name.trim() };
}

function core(text: string): string {
  let t = text.toLowerCase().replace(/[^a-z\s-]/g, ' ').replace(/\s+/g, ' ').trim();
  let prev = '';
  while (prev !== t) {
    prev = t;
    t = t.replace(DESCRIPTORS, '');
  }
  return splitLeadingUnit(t).rest;
}

export type PrepDisplay = {
  /** The task, cleaned: "Chop bacon", not "Chop strips bacon". */
  label: string;
  /** How much of the ingredient the task is for ("4 strips"), when it can be matched. */
  amount: string | null;
};

/**
 * Turn a stored prep task into what Prep Mode shows: a clean verb + ingredient
 * label, plus the amount from the matching ingredient so "Grate garlic" says
 * how much garlic. Labels that don't start with a verb + ingredient (preheat,
 * room temperature) pass through untouched.
 */
export function describePrepItem(label: string, ingredients: readonly PrepIngredient[]): PrepDisplay {
  const trimmed = label.trim();
  const space = trimmed.indexOf(' ');
  if (space < 0) return { label: trimmed, amount: null };
  const verb = trimmed.slice(0, space);
  const object = trimmed.slice(space + 1);
  if (/^(preheat|bring|soften|melt)$/i.test(verb)) return { label: trimmed, amount: null };

  const { unit: labelUnit, rest } = splitLeadingUnit(object);
  const target = core(rest);
  if (!target) return { label: trimmed, amount: null };

  const match = ingredients.find((ing) => {
    const name = core(ing.name);
    return name === target || name.endsWith(` ${target}`) || target.endsWith(` ${name}`);
  });

  const cleanLabel = `${verb} ${rest}`;
  if (!match) return { label: cleanLabel, amount: null };

  // Put a unit the importer left on the name back with the number.
  const { unit: nameUnit } = splitLeadingUnit(match.name);
  const unit = nameUnit ?? labelUnit;
  const amount = [match.amount.trim(), unit && !match.amount.toLowerCase().includes(unit.toLowerCase()) ? unit : '']
    .filter(Boolean)
    .join(' ');
  return { label: cleanLabel, amount: amount || null };
}

// Leading knife verbs in an ingredient name ("shredded carrots") and the task
// each implies. Mirrors the importer's rule (supabase/functions/import-recipe/
// jsonld.ts, ingredientToPrepTask) so recipes imported before that rule
// existed get the same tasks without a re-import.
const LEADING_KNIFE: Record<string, string> = {
  diced: 'Dice', minced: 'Mince', chopped: 'Chop', sliced: 'Slice', halved: 'Halve',
  quartered: 'Quarter', crushed: 'Crush', grated: 'Grate', shredded: 'Shred',
  zested: 'Zest', peeled: 'Peel', trimmed: 'Trim', cubed: 'Cube',
};
const LEADING_MODIFIER = /^(finely|coarsely|roughly|thinly|thickly|freshly|lightly)\s+/;

/**
 * Prep tasks implied by ingredient names that the stored list doesn't already
 * cover. Returns labels like "Shred carrots"; an ingredient that already has a
 * prep field is left to the importer.
 */
export function impliedPrepTasks(
  ingredients: readonly PrepIngredient[],
  existingLabels: readonly string[],
): string[] {
  const covered = new Set(existingLabels.map((l) => core(l.slice(l.indexOf(' ') + 1))));
  const out: string[] = [];
  for (const ing of ingredients) {
    if (ing.prep) continue;
    const lower = ing.name.toLowerCase().trim().replace(LEADING_MODIFIER, '');
    const verb = Object.keys(LEADING_KNIFE).find((v) => lower.startsWith(`${v} `));
    if (!verb) continue;
    const object = lower.slice(verb.length + 1).replace(/^(fresh|freshly)\s+/, '').trim();
    if (!object || covered.has(core(object))) continue;
    covered.add(core(object));
    out.push(`${LEADING_KNIFE[verb]} ${object}`);
  }
  return out;
}
