// Pure (no app imports) so the Deno tests in __tests__ can load it directly.
// Picks what Home's doors show from the user's recipes and completed cooks.

export type HomeRecipe = { id: string; title: string; duration: string };

export type HomeSelection = {
  /** Recipe behind the most recent completed cook; null when nothing is cooked. */
  lastCooked: HomeRecipe | null;
  /** Most recently added recipe with no completed cook; null when all are cooked. */
  tryNew: HomeRecipe | null;
  recipeCount: number;
};

/**
 * `recipes` must be newest-added first and `cooks` newest-completed first (the
 * order the live queries return them in). Cooks cascade-delete with their
 * recipe, but a cook whose recipe is gone is skipped anyway rather than
 * leaving "Cook again" empty.
 */
export function selectHomeDoors(
  recipes: readonly HomeRecipe[],
  cooks: readonly { recipeId: string }[],
): HomeSelection {
  const byId = new Map(recipes.map((r) => [r.id, r]));
  const cookedIds = new Set(cooks.map((c) => c.recipeId));

  let lastCooked: HomeRecipe | null = null;
  for (const cook of cooks) {
    const recipe = byId.get(cook.recipeId);
    if (recipe) {
      lastCooked = recipe;
      break;
    }
  }

  const tryNew = recipes.find((r) => !cookedIds.has(r.id)) ?? null;

  return { lastCooked, tryNew, recipeCount: recipes.length };
}
