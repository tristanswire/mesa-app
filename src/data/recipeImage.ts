import AsyncStorage from '@react-native-async-storage/async-storage';
import { and, eq, like } from 'drizzle-orm';
import { Paths } from 'expo-file-system';
import { db } from '../db/client';
import { recipes } from '../db/schema';
import { planPhotoPathMigration, resolveStoredImage, toStoredImage } from '../lib/photoPath';

/**
 * The one place recipes.image_url is translated. Writers store
 * imageForStorage(...); readers hand screens imageForDisplay(...). The column
 * holds "recipe-photos/{file}" for a picture on the phone (never an absolute
 * path, which iOS can invalidate by moving the app's container), an https URL
 * for one not yet moved, or null. See lib/photoPath.ts.
 */

/** The value to write to image_url for a picture (a file:// URI, a stored name or a URL). */
export function imageForStorage(value: string | null | undefined): string | null {
  return toStoredImage(value);
}

/** A stored image_url as a URI an <Image> can load, resolved against today's documents directory. */
export function imageForDisplay(stored: string | null | undefined): string | null {
  return resolveStoredImage(stored, Paths.document.uri);
}

const MIGRATED_KEY = 'mesa.photoPaths.v1';

/**
 * One-time rewrite of legacy absolute paths ("file:///…/Documents/recipe-photos/x.jpg")
 * to file names ("recipe-photos/x.jpg"). Remote URLs are left for
 * data/imageMove.ts. Each update is guarded on the old value, so it is
 * idempotent and never overwrites a change made meanwhile. Marked done only
 * when every rewrite succeeded; otherwise it runs again next launch. Never throws.
 */
export async function migrateLegacyPhotoPaths(): Promise<number> {
  try {
    if ((await AsyncStorage.getItem(MIGRATED_KEY)) === '1') return 0;

    const rows = await db
      .select({ id: recipes.id, imageUrl: recipes.imageUrl })
      .from(recipes)
      .where(like(recipes.imageUrl, 'file://%'));

    let rewritten = 0;
    for (const step of planPhotoPathMigration(rows)) {
      await db
        .update(recipes)
        .set({ imageUrl: step.to })
        .where(and(eq(recipes.id, step.id), eq(recipes.imageUrl, step.from)));
      rewritten += 1;
    }

    await AsyncStorage.setItem(MIGRATED_KEY, '1');
    return rewritten;
  } catch (e) {
    console.error('[recipeImage] photo path migration failed', e instanceof Error ? e.name : typeof e);
    return 0;
  }
}
