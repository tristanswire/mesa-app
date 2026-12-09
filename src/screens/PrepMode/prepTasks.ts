import type { RecipeDetail } from '../../data/recipes';
import { impliedPrepTasks } from '../../lib/prepLabel';

export type PrepTask = RecipeDetail['prepItems'][number];

/**
 * Prep Mode's task list: the stored tasks plus any the ingredient names imply
 * ("shredded carrots") that older imports missed. Implied tasks aren't stored;
 * their ids come from their label so a saved check still finds them after a
 * relaunch. Recipe Detail uses the same list to decide whether "Start cooking"
 * opens Prep Mode or goes straight to Cook Mode.
 */
export function buildPrepTasks(recipe: Pick<RecipeDetail, 'prepItems' | 'ingredients'>): PrepTask[] {
  return [
    ...recipe.prepItems,
    ...impliedPrepTasks(
      recipe.ingredients,
      recipe.prepItems.map((p) => p.label),
    ).map((label) => ({ id: `implied:${label}`, label, duration: null, defaultChecked: false })),
  ];
}
