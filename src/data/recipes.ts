import { and, desc, eq, inArray, isNotNull, or, sql } from 'drizzle-orm';
import type { AnySQLiteColumn } from 'drizzle-orm/sqlite-core';
import { db } from '../db/client';
import { clearRecipeChecks } from './checks';
import { deleteRecipePhotoFile, saveRecipePhoto, sweepOrphanPhotos } from '../lib/recipePhoto';
import {
  buildLikePattern,
  LIKE_ESCAPE,
  rankMatches,
  SEARCH_RANK,
  type SearchRank,
} from '../lib/search';
import {
  clicks,
  cookPrepState,
  cooks,
  ingredients,
  prepItems,
  recipes,
  recipeTags,
  steps,
  tools,
} from '../db/schema';
import {
  StepIngredientsSchema,
  StepSegmentsSchema,
  StepTimersSchema,
  type StepIngredient,
  type StepSegment,
  type StepTimer,
} from '../db/typeguards';
import { getCurrentUserId } from './user';
import { imageForDisplay, imageForStorage } from './recipeImage';

// Category vocabulary and the read-side resolution live in lib/categories so
// they can be unit-tested without a database.
export {
  RECIPE_CATEGORIES,
  RECIPE_CATEGORY_LABELS,
  normalizeCategory,
  resolveCategory,
  type RecipeCategory,
} from '../lib/categories';
import {
  RECIPE_CATEGORY_SET,
  normalizeCategory,
  resolveCategory,
  type RecipeCategory,
} from '../lib/categories';

export type RecipeListItem = {
  id: string;
  title: string;
  duration: string;
  tag: string | null;
  category: RecipeCategory | null;
  tintKey: string | null;
  imageUrl: string | null;
};

export type RecipeDetail = {
  id: string;
  title: string;
  duration: string;
  servings: number;
  tag: string | null;
  category: RecipeCategory | null;
  /** Auto-generated at import: cuisine, attributes, and a time bucket. */
  tags: string[];
  tintKey: 'terracotta' | 'olive' | null;
  imageUrl: string | null;
  // Null for manual/photo recipes — the detail screen hides "View Original"
  // when there's nothing to open.
  sourceUrl: string | null;
  ingredients: { id: string; amount: string; name: string; prep: string | null }[];
  steps: {
    id: string;
    orderIndex: number;
    segments: StepSegment[];
    ingredients: StepIngredient[];
    timers: StepTimer[];
  }[];
  prepItems: { id: string; label: string; duration: string | null; defaultChecked: boolean }[];
  tools: {
    id: string;
    name: string;
    // Kept as stored, but not displayed: Amazon Associates doesn't allow a
    // hardcoded or estimated price beside an Amazon link. See AffiliateCard.
    price: string;
    partner: string;
    affiliateUrl: string | null;
  }[];
};

export async function listRecipes(): Promise<RecipeListItem[]> {
  const userId = await getCurrentUserId();
  const rows = await db
    .select({
      id: recipes.id,
      title: recipes.title,
      duration: recipes.duration,
      tag: recipes.tag,
      category: recipes.category,
      tintKey: recipes.tintKey,
      imageUrl: recipes.imageUrl,
    })
    .from(recipes)
    .where(eq(recipes.userId, userId))
    .orderBy(desc(recipes.createdAt), desc(sql`rowid`));

  return rows.map((r) => ({
    ...r,
    category: resolveCategory(r.category, r.tag),
    imageUrl: imageForDisplay(r.imageUrl),
  }));
}

export async function setRecipeCategory(
  recipeId: string,
  category: RecipeCategory | null,
): Promise<void> {
  const userId = await getCurrentUserId();
  if (category !== null && !RECIPE_CATEGORY_SET.has(category)) {
    throw new Error(`[recipes] invalid category: ${category}`);
  }
  await db
    .update(recipes)
    .set({ category, updatedAt: new Date().toISOString() })
    .where(and(eq(recipes.id, recipeId), eq(recipes.userId, userId)));
}

export type RecipeEdits = {
  title: string;
  duration: string;
  servings: number;
  /** The full list in display order. `id` is absent for a line added in the editor. */
  ingredients: { id?: string; amount: string; name: string; prep: string | null }[];
};

/**
 * Save the user's corrections to an imported recipe: title, time, servings
 * and the ingredient list (reworded, reordered, added, removed). One
 * transaction, so a failure can't leave half the list rewritten.
 *
 * Steps are untouched. Their inline chips carry their own display text, so an
 * ingredient renamed here keeps its old wording inside the step until the
 * step itself is re-imported.
 */
export async function updateRecipe(recipeId: string, edits: RecipeEdits): Promise<void> {
  const userId = await getCurrentUserId();
  const owned = await db
    .select({ id: recipes.id })
    .from(recipes)
    .where(and(eq(recipes.id, recipeId), eq(recipes.userId, userId)));
  if (owned.length === 0) throw new Error('[recipes] cannot edit a recipe you do not own');

  const title = edits.title.trim();
  if (!title) throw new Error('[recipes] title is required');
  const servings = Math.max(1, Math.round(edits.servings));
  const lines = edits.ingredients
    .map((ing) => ({ ...ing, amount: ing.amount.trim(), name: ing.name.trim(), prep: ing.prep?.trim() || null }))
    .filter((ing) => ing.name.length > 0);

  const existing = await db
    .select({ id: ingredients.id })
    .from(ingredients)
    .where(eq(ingredients.recipeId, recipeId));
  const keep = new Set(lines.map((l) => l.id).filter((id): id is string => !!id));
  const stamp = Date.now();

  db.transaction((tx) => {
    tx.update(recipes)
      .set({ title, duration: edits.duration.trim(), servings, updatedAt: new Date().toISOString() })
      .where(and(eq(recipes.id, recipeId), eq(recipes.userId, userId)))
      .run();
    for (const row of existing) {
      if (!keep.has(row.id)) tx.delete(ingredients).where(eq(ingredients.id, row.id)).run();
    }
    lines.forEach((line, orderIndex) => {
      if (line.id && existing.some((row) => row.id === line.id)) {
        tx.update(ingredients)
          .set({ amount: line.amount, name: line.name, prep: line.prep, orderIndex })
          .where(eq(ingredients.id, line.id))
          .run();
      } else {
        tx.insert(ingredients)
          .values({
            id: `${recipeId}_ing_e${stamp}_${orderIndex}`,
            recipeId,
            amount: line.amount,
            name: line.name,
            prep: line.prep,
            orderIndex,
          })
          .run();
      }
    });
  });
}

/**
 * Store a user-chosen photo for this recipe.
 *
 * `processedUri` must already be a downscaled JPEG in the cache directory (see
 * captureRecipePhotoFile). The file is moved into durable storage and the
 * previous local photo, if any, is deleted. Returns the new picture as a
 * displayable `file://` URI so the caller can update its view without a
 * re-fetch; the row stores the file name (see data/recipeImage.ts).
 */
export async function setRecipePhoto(recipeId: string, processedUri: string): Promise<string> {
  const userId = await getCurrentUserId();

  const owned = await db
    .select({ id: recipes.id, imageUrl: recipes.imageUrl })
    .from(recipes)
    .where(and(eq(recipes.id, recipeId), eq(recipes.userId, userId)));
  if (owned.length === 0) throw new Error('[recipes] cannot set photo on a recipe you do not own');

  const stored = saveRecipePhoto(recipeId, processedUri, owned[0].imageUrl);

  await db
    .update(recipes)
    .set({ imageUrl: imageForStorage(stored), updatedAt: new Date().toISOString() })
    .where(and(eq(recipes.id, recipeId), eq(recipes.userId, userId)));

  return imageForDisplay(stored) ?? stored;
}

// Hard-deletes a recipe and everything hanging off it. `PRAGMA foreign_keys =
// ON` is now set at connection open (`src/db/client.ts`), so the schema's
// `onDelete: 'cascade'` declarations would clear these children on their own.
// The explicit deletes are kept deliberately: they are deepest-first and
// therefore FK-safe either way, they keep the delete correct on any pre-pragma
// database, and they document the full blast radius at the call site. Belt and
// braces — do not remove one on the assumption the other is running. Wrapped in
// a transaction so a mid-way failure can't leave a half-deleted recipe behind.
export async function deleteRecipe(recipeId: string): Promise<void> {
  const userId = await getCurrentUserId();

  // Ownership check up front — the delete below is scoped to this user, and
  // bailing early avoids clearing children of someone else's recipe.
  const owned = await db
    .select({ id: recipes.id, imageUrl: recipes.imageUrl })
    .from(recipes)
    .where(and(eq(recipes.id, recipeId), eq(recipes.userId, userId)));
  if (owned.length === 0) return;

  // Captured before the row is gone. The file is unlinked after the
  // transaction commits so a rolled-back delete can't orphan the recipe from
  // its photo.
  const localPhoto = owned[0].imageUrl;

  db.transaction((tx) => {
    // cook_prep_state points at both cooks and prep_items, so it goes first.
    tx.delete(cookPrepState)
      .where(
        or(
          inArray(
            cookPrepState.cookId,
            tx.select({ id: cooks.id }).from(cooks).where(eq(cooks.recipeId, recipeId)),
          ),
          inArray(
            cookPrepState.prepItemId,
            tx.select({ id: prepItems.id }).from(prepItems).where(eq(prepItems.recipeId, recipeId)),
          ),
        ),
      )
      .run();
    tx.delete(clicks).where(eq(clicks.recipeId, recipeId)).run();
    tx.delete(cooks).where(eq(cooks.recipeId, recipeId)).run();
    tx.delete(tools).where(eq(tools.recipeId, recipeId)).run();
    tx.delete(prepItems).where(eq(prepItems.recipeId, recipeId)).run();
    tx.delete(steps).where(eq(steps.recipeId, recipeId)).run();
    tx.delete(ingredients).where(eq(ingredients.recipeId, recipeId)).run();
    tx.delete(recipeTags).where(eq(recipeTags.recipeId, recipeId)).run();
    tx.delete(recipes)
      .where(and(eq(recipes.id, recipeId), eq(recipes.userId, userId)))
      .run();
  });

  // Cascade doesn't reach the filesystem — without this the JPEG outlives the
  // recipe forever, invisible to the user and to any cleanup path. Every local
  // picture is covered, whatever its source: a photo the user added, a link
  // import's picture, or one moved from the old Storage bucket.
  deleteRecipePhotoFile(localPhoto);
  // Saved ingredient and prep checks live in local storage, outside the
  // cascade; drop them too.
  void clearRecipeChecks(recipeId);
}

export async function getRecipe(id: string): Promise<RecipeDetail | null> {
  const result = await db.query.recipes.findFirst({
    where: eq(recipes.id, id),
    with: {
      ingredients: { orderBy: (ing, { asc }) => [asc(ing.orderIndex)] },
      steps: { orderBy: (s, { asc }) => [asc(s.orderIndex)] },
      prepItems: { orderBy: (p, { asc }) => [asc(p.orderIndex)] },
      recipeTags: { orderBy: (t, { asc }) => [asc(t.orderIndex)] },
      tools: { orderBy: (t, { asc }) => [asc(t.orderIndex)] },
    },
  });

  if (!result) return null;

  const steps = result.steps.map((step) => ({
    id: step.id,
    orderIndex: step.orderIndex,
    segments: StepSegmentsSchema.parse(JSON.parse(step.segmentsJson)),
    ingredients: StepIngredientsSchema.parse(JSON.parse(step.ingredientsJson)),
    timers: StepTimersSchema.parse(JSON.parse(step.timersJson)),
  }));

  return {
    id: result.id,
    title: result.title,
    duration: result.duration,
    servings: result.servings,
    tag: result.tag,
    category: resolveCategory(result.category, result.tag),
    tags: result.recipeTags.map((t) => t.tag),
    tintKey: result.tintKey as 'terracotta' | 'olive' | null,
    imageUrl: imageForDisplay(result.imageUrl),
    sourceUrl: result.sourceUrl,
    ingredients: result.ingredients.map((ing) => ({
      id: ing.id,
      amount: ing.amount,
      name: ing.name,
      prep: ing.prep,
    })),
    steps,
    prepItems: result.prepItems.map((p) => ({
      id: p.id,
      label: p.label,
      duration: p.duration,
      defaultChecked: p.defaultChecked,
    })),
    tools: result.tools.map((t) => ({
      id: t.id,
      name: t.name,
      price: t.price,
      partner: t.partner,
      affiliateUrl: t.affiliateUrl,
    })),
  };
}

/**
 * One-time-per-launch cleanup of stored photos whose recipe no longer exists.
 *
 * The live id set is read unscoped — every user, soft-deleted rows included —
 * because the two failure modes are not symmetric: keeping a stale file wastes
 * a few hundred kilobytes, while wrongly classifying a live recipe as gone
 * destroys a photo the user chose.
 */
export async function sweepOrphanRecipePhotos(): Promise<number> {
  const rows = await db.select({ id: recipes.id }).from(recipes);
  const removed = sweepOrphanPhotos(new Set(rows.map((r) => r.id)));
  if (removed > 0) {
    console.log(`[recipes] removed ${removed} orphaned photo${removed === 1 ? '' : 's'}`);
  }
  return removed;
}

// ── Search ──────────────────────────────────────────────────────────────────

// Ranking and pattern-building live in lib/search.ts so they can be tested
// without a database; this half is only the queries.
export { SEARCH_RANK, type SearchRank } from '../lib/search';

/**
 * Recipe ids matching `query` across title, tags, ingredient names, and the
 * notes left after a cook — mapped to the rank of the best field that matched.
 *
 * Four narrow queries rather than one join. Joining ingredients and cooks onto
 * recipes multiplies rows per recipe and needs a DISTINCT plus a per-field CASE
 * to rank; merging four small id lists in code says the same thing plainly and
 * is comfortably fast at the scale of a personal library. The four run
 * concurrently, so the round trip is the slowest one rather than their sum.
 *
 * Matching is case-insensitive and substring-based on both sides, so "chick"
 * finds "Chicken Piccata".
 */
export async function searchRecipeIds(query: string): Promise<Map<string, SearchRank>> {
  const pattern = buildLikePattern(query);
  if (pattern === null) return new Map();

  const userId = await getCurrentUserId();
  // The escape character is a literal, not a bound parameter: SQLite wants a
  // single-character expression there and a placeholder is needlessly close to
  // the edge of what it accepts. LIKE_ESCAPE is our own constant, never user
  // input, so raw interpolation carries no injection risk.
  const escapeClause = sql.raw(`ESCAPE '${LIKE_ESCAPE}'`);
  const matches = (column: AnySQLiteColumn) =>
    sql`lower(${column}) LIKE ${pattern} ${escapeClause}`;

  const [titleRows, tagRows, ingredientRows, noteRows] = await Promise.all([
    db
      .select({ id: recipes.id })
      .from(recipes)
      .where(and(eq(recipes.userId, userId), matches(recipes.title))),
    db
      .selectDistinct({ id: recipeTags.recipeId })
      .from(recipeTags)
      .innerJoin(recipes, eq(recipeTags.recipeId, recipes.id))
      .where(and(eq(recipes.userId, userId), matches(recipeTags.tag))),
    db
      .selectDistinct({ id: ingredients.recipeId })
      .from(ingredients)
      .innerJoin(recipes, eq(ingredients.recipeId, recipes.id))
      .where(and(eq(recipes.userId, userId), matches(ingredients.name))),
    db
      .selectDistinct({ id: cooks.recipeId })
      .from(cooks)
      .where(and(eq(cooks.userId, userId), isNotNull(cooks.notes), matches(cooks.notes))),
  ]);

  return rankMatches([
    { ids: titleRows.map((r) => r.id), rank: SEARCH_RANK.title },
    { ids: tagRows.map((r) => r.id), rank: SEARCH_RANK.tag },
    { ids: ingredientRows.map((r) => r.id), rank: SEARCH_RANK.ingredient },
    { ids: noteRows.map((r) => r.id), rank: SEARCH_RANK.note },
  ]);
}
