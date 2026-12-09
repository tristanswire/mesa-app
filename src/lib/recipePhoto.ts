import { Directory, File, Paths } from 'expo-file-system';
import { isLocalPhoto, PHOTO_DIR_NAME, resolveStoredImage, toStoredImage } from './photoPath';

/**
 * Every recipe picture Mesa keeps lives here: photos the user adds, pictures
 * from link imports, and pictures moved over from the old Storage bucket. The
 * document directory (not cache) so iOS can't reclaim them under storage
 * pressure: none of them can be downloaded again.
 */

function photoDir(): Directory {
  const dir = new Directory(Paths.document, PHOTO_DIR_NAME);
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

/**
 * True for pictures this module owns: a stored "recipe-photos/{file}" name, a
 * legacy absolute path, or a file:// URI inside the directory. A recipe
 * imported before pictures moved to the phone may still hold a remote https
 * URL until data/imageMove.ts runs; this keeps cleanup from trying to unlink
 * something it didn't create.
 */
export function isLocalRecipePhoto(value: string | null | undefined): boolean {
  return isLocalPhoto(value);
}

/**
 * Delete a local photo, given its stored image_url value (or a file:// URI in
 * the directory). Safe to call with a remote URL, null, or a missing file.
 */
export function deleteRecipePhotoFile(value: string | null | undefined): void {
  const uri = resolveStoredImage(value, Paths.document.uri);
  if (!uri || !isLocalPhoto(value)) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch (e) {
    // A leaked file wastes a few hundred KB; failing the user's action over it
    // would be worse. Log and move on.
    console.error('[recipePhoto] failed to delete', uri, e);
  }
}

/**
 * Move a processed JPEG into durable storage and return the value to store in
 * image_url: "recipe-photos/{file}", never the absolute path (see photoPath.ts).
 *
 * The filename carries a timestamp rather than being just the recipe id:
 * React Native's Image component caches by URI, so overwriting the same path
 * would keep showing the old photo until the app restarts. A fresh name per
 * save sidesteps the cache entirely — which is why deleting the previous file
 * is required rather than incidental.
 */
export function saveRecipePhoto(
  recipeId: string,
  processedUri: string,
  previousImageUrl: string | null,
): string {
  const dir = photoDir();
  const destination = new File(dir, `${recipeId}-${Date.now()}.jpg`);

  const source = new File(processedUri);
  source.move(destination);

  // Only after the new file is safely in place, so a failed move can't leave
  // the recipe with no photo at all.
  deleteRecipePhotoFile(previousImageUrl);

  const stored = toStoredImage(destination.uri);
  if (!stored) throw new Error('[recipePhoto] saved photo is outside recipe-photos');
  return stored;
}

/**
 * Delete photos left behind by recipes that no longer exist — a delete that
 * failed partway, or a database restored without its files.
 *
 * Filenames are `${recipeId}-${timestamp}.jpg` and a recipe id contains dashes
 * of its own, so ownership is decided by prefix-matching the live id set rather
 * than by splitting the name apart. A file is removed only when no live recipe
 * claims it; a photo belonging to a real recipe is never touched.
 *
 * Returns the number of files removed. Never throws — a failed sweep costs a
 * few stale kilobytes, which is not worth interrupting a launch over.
 */
export function sweepOrphanPhotos(liveRecipeIds: ReadonlySet<string>): number {
  let removed = 0;

  try {
    // Deliberately not photoDir(): the sweep should never create the directory
    // it is cleaning.
    const dir = new Directory(Paths.document, PHOTO_DIR_NAME);
    if (!dir.exists) return 0;

    for (const entry of dir.list()) {
      if (!(entry instanceof File)) continue;
      // The same guard the single-file delete uses, so this can only ever
      // unlink something inside the directory this module owns.
      if (!isLocalRecipePhoto(entry.uri)) continue;

      let owned = false;
      for (const id of liveRecipeIds) {
        if (entry.name.startsWith(`${id}-`)) {
          owned = true;
          break;
        }
      }
      if (owned) continue;

      try {
        entry.delete();
        removed += 1;
      } catch (e) {
        console.error('[recipePhoto] failed to remove orphan', entry.uri, e);
      }
    }
  } catch (e) {
    console.error('[recipePhoto] orphan sweep failed', e);
  }

  return removed;
}
