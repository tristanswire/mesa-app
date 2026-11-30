import { desc, and, eq, isNotNull } from 'drizzle-orm';
import { File, Paths } from 'expo-file-system';
import { db } from '../db/client';
import { cooks, recipes } from '../db/schema';
import { StepIngredientsSchema, StepSegmentsSchema, StepTimersSchema } from '../db/typeguards';
import { RECIPE_CATEGORY_LABELS, resolveCategory } from '../lib/categories';
import {
  buildRecipesMarkdown,
  exportFileName,
  type ExportRecipe,
  type ExportStep,
} from '../lib/recipeExport';
import { getCurrentUserId } from './user';

/** Every recipe the user has, shaped for the Markdown builder. Alphabetical. */
export async function loadRecipesForExport(): Promise<ExportRecipe[]> {
  const userId = await getCurrentUserId();

  const rows = await db.query.recipes.findMany({
    where: eq(recipes.userId, userId),
    with: {
      ingredients: { orderBy: (ing, { asc }) => [asc(ing.orderIndex)] },
      steps: { orderBy: (s, { asc }) => [asc(s.orderIndex)] },
    },
  });

  // Newest first, so the first note seen for a recipe is its latest one. Only
  // cooks that saved notes count; a cook with just a rating has nothing to
  // export.
  const noteRows = await db
    .select({ recipeId: cooks.recipeId, notes: cooks.notes })
    .from(cooks)
    .where(and(eq(cooks.userId, userId), isNotNull(cooks.notes)))
    .orderBy(desc(cooks.startedAt));
  const lastNotes = new Map<string, string>();
  for (const row of noteRows) {
    if (row.notes && row.notes.trim() && !lastNotes.has(row.recipeId)) {
      lastNotes.set(row.recipeId, row.notes);
    }
  }

  return rows
    .map((r): ExportRecipe => {
      const category = resolveCategory(r.category, r.tag);
      return {
        title: r.title,
        sourceUrl: r.sourceUrl,
        duration: r.duration,
        servings: r.servings,
        category: category ? RECIPE_CATEGORY_LABELS[category] : null,
        ingredients: r.ingredients.map((i) => ({ amount: i.amount, name: i.name, prep: i.prep })),
        steps: r.steps.map(parseStepForExport),
        lastCookNotes: lastNotes.get(r.id) ?? null,
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
}

/**
 * Stored step JSON → export shape. A step that no longer parses exports as
 * empty (and is skipped by the builder) instead of failing the whole backup.
 */
function parseStepForExport(step: {
  id: string;
  segmentsJson: string;
  ingredientsJson: string;
  timersJson: string;
}): ExportStep {
  try {
    return {
      segments: StepSegmentsSchema.parse(JSON.parse(step.segmentsJson)),
      ingredients: StepIngredientsSchema.parse(JSON.parse(step.ingredientsJson)),
      timers: StepTimersSchema.parse(JSON.parse(step.timersJson)),
    };
  } catch (e) {
    console.error('[export] could not read step', step.id, e);
    return { segments: [], ingredients: [], timers: [] };
  }
}

export type RecipesExportFile = { uri: string; count: number };

/**
 * Write the Markdown backup into the cache directory and return its file URI,
 * ready for the iOS share sheet. Cache, not documents: the file is a one-shot
 * hand-off, and iOS may clear it afterwards. Nothing in the library changes.
 */
export async function writeRecipesExportFile(now: Date = new Date()): Promise<RecipesExportFile> {
  const recipesToExport = await loadRecipesForExport();
  const markdown = buildRecipesMarkdown(recipesToExport, now);

  const file = new File(Paths.cache, exportFileName(now));
  // Exporting twice in a day reuses the name; start from a clean file.
  if (file.exists) file.delete();
  file.create();
  file.write(markdown);

  return { uri: file.uri, count: recipesToExport.length };
}
