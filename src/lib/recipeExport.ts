// Markdown backup of the recipe library. Pure (no React Native, no database,
// no file system) so it can be unit-tested under Deno; the data layer gathers
// the rows and the Profile screen writes the file and opens the share sheet.
//
// Recipes live only on the phone, so this file is the user's way out: it has
// to read well in any text editor, not just a Markdown viewer.

// Structural copies of the stored shapes (not imported from db/typeguards) so
// this file has no imports and loads anywhere.
export type ExportStepSegment =
  | { type: 'text'; content: string }
  | { type: 'ingredient'; ingredientId: string }
  | { type: 'timer'; timerId: string };

export type ExportStep = {
  segments: ExportStepSegment[];
  ingredients: { id: string; display: string }[];
  timers: { id: string; label: string }[];
};

export type ExportRecipe = {
  title: string;
  sourceUrl: string | null;
  /** Total time as stored, e.g. "35 min". */
  duration: string;
  servings: number;
  /** Display label ("Dinner"), already resolved by the caller. */
  category: string | null;
  ingredients: { amount: string; name: string; prep: string | null }[];
  steps: ExportStep[];
  /** Notes saved after the most recent cook that has any; null when there are none. */
  lastCookNotes: string | null;
};

const pad2 = (n: number) => String(n).padStart(2, '0');

/** YYYY-MM-DD in the device's local time zone: the day the user sees on their phone. */
export function localDateStamp(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** `mesa-recipes-YYYY-MM-DD.md` */
export function exportFileName(date: Date): string {
  return `mesa-recipes-${localDateStamp(date)}.md`;
}

/** One line of plain text: newlines and runs of whitespace become single spaces. */
function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** "2 cups flour, sifted": the same wording Recipe Detail shows. */
export function ingredientText(ing: { amount: string; name: string; prep: string | null }): string {
  const base = [oneLine(ing.amount), oneLine(ing.name)].filter(Boolean).join(' ');
  const prep = ing.prep ? oneLine(ing.prep) : '';
  return prep ? `${base}, ${prep}` : base;
}

/**
 * A step as plain text with its inline chips spelled out: an ingredient chip
 * becomes its display text ("2 tbsp butter") and a timer chip its label
 * ("10 min"). A chip whose target is missing contributes nothing rather than a
 * stray id.
 */
export function stepPlainText(step: ExportStep): string {
  const raw = step.segments
    .map((seg) => {
      if (seg.type === 'text') return seg.content;
      if (seg.type === 'ingredient') {
        return step.ingredients.find((i) => i.id === seg.ingredientId)?.display ?? '';
      }
      return step.timers.find((t) => t.id === seg.timerId)?.label ?? '';
    })
    .join('');
  return oneLine(raw);
}

function recipeBlock(recipe: ExportRecipe): string {
  const lines: string[] = [];
  lines.push(`## ${oneLine(recipe.title) || 'Untitled recipe'}`, '');

  if (recipe.sourceUrl) lines.push(`- Source: ${oneLine(recipe.sourceUrl)}`);
  if (recipe.duration.trim()) lines.push(`- Time: ${oneLine(recipe.duration)}`);
  lines.push(`- Servings: ${recipe.servings}`);
  if (recipe.category) lines.push(`- Category: ${oneLine(recipe.category)}`);
  lines.push('');

  lines.push('### Ingredients', '');
  const ingredientLines = recipe.ingredients.map(ingredientText).filter(Boolean);
  if (ingredientLines.length === 0) lines.push('_No ingredients saved._');
  else for (const text of ingredientLines) lines.push(`- ${text}`);
  lines.push('');

  lines.push('### Steps', '');
  const stepLines = recipe.steps.map(stepPlainText).filter(Boolean);
  if (stepLines.length === 0) lines.push('_No steps saved._');
  else stepLines.forEach((text, i) => lines.push(`${i + 1}. ${text}`));
  lines.push('');

  const notes = recipe.lastCookNotes?.trim();
  if (notes) {
    lines.push('### Notes from your last cook', '');
    // Blockquoted line by line: a note that starts a line with "#" or "1." must
    // not turn into a heading or a list in the middle of the recipe.
    for (const line of notes.split(/\r?\n/)) lines.push(line.trim() ? `> ${line.trim()}` : '>');
    lines.push('');
  }

  return lines.join('\n');
}

/**
 * The whole library as one Markdown document, in the order given. An empty
 * list still produces a valid (if empty) document; the caller is expected to
 * disable export before it gets there.
 */
export function buildRecipesMarkdown(recipes: ExportRecipe[], exportedAt: Date): string {
  const count = `${recipes.length} ${recipes.length === 1 ? 'recipe' : 'recipes'}`;
  const header = [
    '# Mesa recipes',
    '',
    `Exported ${localDateStamp(exportedAt)} · ${count}`,
    '',
  ].join('\n');
  if (recipes.length === 0) return `${header}\n`;
  return `${header}\n---\n\n${recipes.map(recipeBlock).join('\n---\n\n')}`.replace(/\n*$/, '\n');
}
