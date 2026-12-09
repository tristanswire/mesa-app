/**
 * Recognizing recipe pictures that still live in the old Supabase Storage
 * bucket. Link imports used to store their picture in the public
 * `recipe-images` bucket and save its URL; they now save the picture on the
 * phone. src/data/imageMove.ts moves the old ones over, once.
 *
 * Pure (a regex, no URL parsing): React Native's URL lacks `pathname` unless
 * the polyfill has loaded, and this has to work in tests too.
 */

export const RECIPE_IMAGES_BUCKET = 'recipe-images';

/**
 * SQL LIKE prefilter for recipes.image_url. Broad on purpose; every match is
 * confirmed with isBucketImageUrl before anything is downloaded.
 */
export const BUCKET_URL_LIKE = `%/storage/v1/object/%/${RECIPE_IMAGES_BUCKET}/%`;

// https://<project>.supabase.co/storage/v1/object/public/recipe-images/<file>
// (also the /sign/ and /authenticated/ forms, in case a URL was ever stored
// that way). The file part must be non-empty and the scheme http(s).
const BUCKET_URL_RE = new RegExp(
  `^https?://[^/?#\\s]+/storage/v1/object/(?:public|sign|authenticated)/${RECIPE_IMAGES_BUCKET}/[^?#\\s/][^?#\\s]*(?:[?#]\\S*)?$`,
  'i',
);

/** True when a stored image_url points at the old Storage bucket. */
export function isBucketImageUrl(url: string | null | undefined): url is string {
  return typeof url === 'string' && BUCKET_URL_RE.test(url.trim());
}

/**
 * What a failed download means for the move. Only Storage's own "this object
 * or bucket doesn't exist" answer counts as gone: a 404, or a 400 whose body
 * says not_found / "Bucket not found" (older Storage versions answer that
 * way). Then the picture is gone for good (the bucket was emptied), and the
 * recipe drops to its placeholder rather than retrying on every launch.
 * Everything else, including a bare 400 from a paused project or a gateway,
 * offline, timeouts and 5xx, is retried on the next launch.
 */
export function downloadFailureKind(status: number, body = ''): 'gone' | 'retry' {
  if (status === 404) return 'gone';
  if (status === 400 && /not[_ ]found/i.test(body)) return 'gone';
  return 'retry';
}
