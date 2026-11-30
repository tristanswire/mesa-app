// Pure (no app imports) so the Deno tests in __tests__ can load it directly.

// User-assignable meal category. Stored as plain text in SQLite (no enum), with
// validation enforced on writes via RECIPE_CATEGORY_SET. Nullable: a recipe
// with no category set just doesn't appear when filtering by one.
export type RecipeCategory =
  | 'breakfast'
  | 'lunch'
  | 'dinner'
  | 'dessert'
  | 'snack'
  | 'drink'
  | 'side'
  | 'appetizer'
  | 'other';

export const RECIPE_CATEGORIES: readonly RecipeCategory[] = [
  'breakfast', 'lunch', 'dinner', 'dessert', 'snack', 'drink', 'side', 'appetizer', 'other',
] as const;

export const RECIPE_CATEGORY_SET: ReadonlySet<string> = new Set<string>(RECIPE_CATEGORIES);

export const RECIPE_CATEGORY_LABELS: Record<RecipeCategory, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  dessert: 'Dessert',
  snack: 'Snack',
  drink: 'Drink',
  side: 'Side',
  appetizer: 'Appetizer',
  other: 'Other',
};

// Coerce any string into a valid RecipeCategory or null. Use this on every
// untrusted input (LLM responses, legacy DB rows, deeplinks) before persisting
// so a bad value can't reach the schema. Lowercased so "Breakfast" / "BREAKFAST"
// from a noisy AI response both resolve.
export function normalizeCategory(value: string | null | undefined): RecipeCategory | null {
  if (!value) return null;
  const lower = value.trim().toLowerCase();
  return RECIPE_CATEGORY_SET.has(lower) ? (lower as RecipeCategory) : null;
}

/**
 * The meal category a recipe is filed under everywhere in the UI: the stored
 * `category` when set, otherwise the legacy single `tag` when that tag names a
 * category ("Dessert", "Side", "Sides"). Older imports carried meal type only
 * in `tag`, so reading `category` alone left them out of Home's counts and the
 * category filters while their cards still said "Dessert". Every read path goes
 * through this so a card's label, Home's tile count and the filter agree.
 */
export function resolveCategory(
  category: string | null | undefined,
  tag: string | null | undefined,
): RecipeCategory | null {
  return normalizeCategory(category) ?? normalizeCategory(tag) ?? normalizeCategory(singular(tag));
}

/** "Sides" → "Side", "Desserts" → "Dessert": legacy tags were sometimes plural. */
function singular(value: string | null | undefined): string | null {
  if (!value) return null;
  return value.trim().replace(/s$/i, '');
}
