import AsyncStorage from '@react-native-async-storage/async-storage';
import { and, eq, like } from 'drizzle-orm';
import { db } from '../db/client';
import { recipes } from '../db/schema';
import { BUCKET_URL_LIKE, isBucketImageUrl } from '../lib/imageMove';
import { deleteRecipePhotoFile } from '../lib/recipePhoto';
import { saveRecipeImageFromUrl } from './recipeImages';
import { imageForStorage } from './recipeImage';

/**
 * One-time move of recipe pictures from the old Supabase Storage bucket onto
 * the phone. Link imports used to save a public bucket URL in
 * recipes.image_url; each such picture is downloaded once, re-encoded, saved
 * in Documents/recipe-photos/ and its row pointed at the file by name.
 *
 * - Background: started after launch work settles, never awaited by the UI.
 * - Idempotent: a row is only rewritten while it still holds the bucket URL,
 *   so a second run (or a run racing a photo the user just added) changes
 *   nothing it shouldn't.
 * - Retries: a failed download stays as it is and is tried on the next launch.
 *   A picture Storage reports as not found (404, or a 400 not_found body) is
 *   cleared to the placeholder instead, so a deleted bucket can't cause a
 *   download attempt every launch.
 * - Stops looking: once a run leaves nothing to move, a flag skips the query
 *   on later launches. An import from a server that still sends bucket URLs
 *   clears the flag (markImageMovePending), so those get moved too.
 */

const DONE_KEY = 'mesa.imageMove.done';

let running: Promise<void> | null = null;
/** Bumped by markImageMovePending, so a run can't mark done over a newer URL. */
let generation = 0;

/** Give the first screens a moment before any download or re-encode starts. */
const START_DELAY_MS = 2_000;

/** Start the move if it isn't running. Fire-and-forget; never throws. */
export function moveBucketImagesInBackground(): void {
  if (running) return;
  running = new Promise<void>((resolve) => {
    setTimeout(resolve, START_DELAY_MS);
  })
    .then(moveBucketImages)
    .catch((e) => console.error('[imageMove] failed', e instanceof Error ? e.name : typeof e))
    .finally(() => {
      running = null;
    });
}

/** A bucket URL was just stored: look again on the next run. */
export async function markImageMovePending(): Promise<void> {
  generation += 1;
  await AsyncStorage.removeItem(DONE_KEY);
}

async function moveBucketImages(): Promise<void> {
  if ((await AsyncStorage.getItem(DONE_KEY)) === '1') return;
  const startedAt = generation;

  const rows = await db
    .select({ id: recipes.id, imageUrl: recipes.imageUrl })
    .from(recipes)
    .where(like(recipes.imageUrl, BUCKET_URL_LIKE));

  let remaining = 0;
  for (const row of rows) {
    if (!isBucketImageUrl(row.imageUrl)) continue;
    const moved = await moveOne(row.id, row.imageUrl);
    if (!moved) remaining += 1;
  }

  if (remaining === 0 && generation === startedAt) await AsyncStorage.setItem(DONE_KEY, '1');
}

/** True when the row no longer needs moving (moved, gone, or changed meanwhile). */
async function moveOne(recipeId: string, bucketUrl: string): Promise<boolean> {
  const result = await saveRecipeImageFromUrl(recipeId, bucketUrl);
  if (result.status === 'retry') return false;

  // A file name ("recipe-photos/{file}"), never an absolute path.
  const imageUrl = result.status === 'saved' ? imageForStorage(result.uri) : null;
  // Only while the row still holds this exact URL: if the user replaced the
  // photo or deleted the recipe in the meantime, their change stands.
  // updatedAt is left alone so the move doesn't reorder the recipe list.
  const updated = await db
    .update(recipes)
    .set({ imageUrl })
    .where(and(eq(recipes.id, recipeId), eq(recipes.imageUrl, bucketUrl)))
    .returning({ id: recipes.id });

  if (updated.length === 0 && result.status === 'saved') deleteRecipePhotoFile(result.uri);
  return true;
}
