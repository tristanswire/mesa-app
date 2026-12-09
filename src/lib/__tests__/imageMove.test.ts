import { assert, assertEquals, assertFalse } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { BUCKET_URL_LIKE, downloadFailureKind, isBucketImageUrl } from '../imageMove.ts';

const PROJECT = 'https://abcdefghijklmnop.supabase.co';
const FILE = '0f8e2a4b-1c3d-4e5f-8a9b-0c1d2e3f4a5b.jpg';

Deno.test('bucket URLs are recognized', () => {
  assert(isBucketImageUrl(`${PROJECT}/storage/v1/object/public/recipe-images/${FILE}`));
  assert(isBucketImageUrl(`${PROJECT}/storage/v1/object/public/recipe-images/${FILE}?t=1`));
  assert(isBucketImageUrl(`${PROJECT}/storage/v1/object/sign/recipe-images/${FILE}?token=x`));
  assert(isBucketImageUrl(` ${PROJECT}/storage/v1/object/public/recipe-images/${FILE} `));
  assert(isBucketImageUrl(`http://127.0.0.1:54321/storage/v1/object/public/recipe-images/${FILE}`));
});

Deno.test('everything else is left alone', () => {
  assertFalse(isBucketImageUrl(null));
  assertFalse(isBucketImageUrl(undefined));
  assertFalse(isBucketImageUrl(''));
  // A photo already on the phone.
  assertFalse(isBucketImageUrl(`file:///var/mobile/Documents/recipe-photos/${FILE}`));
  // Another bucket, or the bucket with no file.
  assertFalse(isBucketImageUrl(`${PROJECT}/storage/v1/object/public/avatars/${FILE}`));
  assertFalse(isBucketImageUrl(`${PROJECT}/storage/v1/object/public/recipe-images/`));
  // A recipe site's own picture, even one whose path mentions the bucket.
  assertFalse(isBucketImageUrl(`https://recipes.example.com/images/recipe-images/${FILE}`));
  assertFalse(isBucketImageUrl(`ftp://example.com/storage/v1/object/public/recipe-images/${FILE}`));
});

Deno.test('the SQL prefilter matches every recognized URL', () => {
  // LIKE '%/storage/v1/object/%/recipe-images/%', as a regex.
  const like = new RegExp(
    '^' + BUCKET_URL_LIKE.split('%').map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$',
  );
  for (const kind of ['public', 'sign', 'authenticated']) {
    assert(like.test(`${PROJECT}/storage/v1/object/${kind}/recipe-images/${FILE}`), kind);
  }
});

Deno.test('only Storage\'s not-found answers mean the picture is gone; anything else is retried', () => {
  assertEquals(downloadFailureKind(404), 'gone');
  assertEquals(downloadFailureKind(400, '{"statusCode":"404","error":"not_found","message":"Object not found"}'), 'gone');
  assertEquals(downloadFailureKind(400, '{"statusCode":"404","error":"Bucket not found","message":"Bucket not found"}'), 'gone');
  // A bare 400 (a paused project, a gateway) is not proof the picture is gone.
  assertEquals(downloadFailureKind(400), 'retry');
  assertEquals(downloadFailureKind(400, '{"message":"Project paused"}'), 'retry');
  assertEquals(downloadFailureKind(500), 'retry');
  assertEquals(downloadFailureKind(503), 'retry');
  assertEquals(downloadFailureKind(403), 'retry');
});
