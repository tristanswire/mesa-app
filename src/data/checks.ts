import AsyncStorage from '@react-native-async-storage/async-storage';
import { parseStoredChecks, serializeChecks, type CheckMap } from '../lib/cookFlow';

// Ingredient checks (Recipe Detail) and prep checks (Prep Mode), saved per
// recipe in local storage so they survive leaving the screen and relaunching.
// Cleared together when a cook is finished (Cook Mode's Finish, either path);
// leaving Cook Mode with Exit keeps them.

export type CheckKind = 'ingredients' | 'prep';

const key = (kind: CheckKind, recipeId: string) => `mesa.checks.${kind}.${recipeId}`;

/** Saved checks, or null when none were ever saved (or they can't be read). */
export async function loadChecks(kind: CheckKind, recipeId: string): Promise<CheckMap | null> {
  try {
    return parseStoredChecks(await AsyncStorage.getItem(key(kind, recipeId)));
  } catch (e) {
    console.error('[checks] failed to load', e);
    return null;
  }
}

export async function saveChecks(kind: CheckKind, recipeId: string, checks: CheckMap): Promise<void> {
  try {
    await AsyncStorage.setItem(key(kind, recipeId), serializeChecks(checks));
  } catch (e) {
    console.error('[checks] failed to save', e);
  }
}

/** Clear a recipe's ingredient and prep checks: the cook is finished. */
export async function clearRecipeChecks(recipeId: string): Promise<void> {
  try {
    await AsyncStorage.multiRemove([key('ingredients', recipeId), key('prep', recipeId)]);
  } catch (e) {
    console.error('[checks] failed to clear', e);
  }
}
