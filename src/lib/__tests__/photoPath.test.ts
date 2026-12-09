import { assert, assertEquals, assertFalse } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import {
  isLocalPhoto,
  isStoredPhotoName,
  migrateStoredImage,
  photoFileName,
  planPhotoPathMigration,
  resolveStoredImage,
  toStoredImage,
} from '../photoPath.ts';

// Made-up container paths: the point of the change is that these can differ
// between launches.
const DOCS_OLD = 'file:///var/mobile/Containers/Data/Application/AAAA-1111/Documents/';
const DOCS_NEW = 'file:///var/mobile/Containers/Data/Application/BBBB-2222/Documents/';
const FILE = '0f8e2a4b-1c3d-4e5f-8a9b-0c1d2e3f4a5b-1765281600000.jpg';
const BUCKET = 'https://abcdefghijklmnop.supabase.co/storage/v1/object/public/recipe-images/x.jpg';

Deno.test('a saved file:// URI is stored as a file name', () => {
  assertEquals(toStoredImage(`${DOCS_OLD}recipe-photos/${FILE}`), `recipe-photos/${FILE}`);
  assertEquals(toStoredImage(`recipe-photos/${FILE}`), `recipe-photos/${FILE}`);
});

Deno.test('remote URLs are stored as they are; anything else is no picture', () => {
  assertEquals(toStoredImage(BUCKET), BUCKET);
  assertEquals(toStoredImage(null), null);
  assertEquals(toStoredImage(''), null);
  assertEquals(toStoredImage('file:///tmp/elsewhere/x.jpg'), null);
  assertEquals(toStoredImage('data:image/jpeg;base64,AAAA'), null);
});

Deno.test('stored names resolve against today\'s documents directory', () => {
  assertEquals(resolveStoredImage(`recipe-photos/${FILE}`, DOCS_NEW), `${DOCS_NEW}recipe-photos/${FILE}`);
  // With or without the trailing slash.
  assertEquals(
    resolveStoredImage(`recipe-photos/${FILE}`, DOCS_NEW.slice(0, -1)),
    `${DOCS_NEW}recipe-photos/${FILE}`,
  );
});

Deno.test('a legacy absolute path from an old container still resolves into the current one', () => {
  assertEquals(resolveStoredImage(`${DOCS_OLD}recipe-photos/${FILE}`, DOCS_NEW), `${DOCS_NEW}recipe-photos/${FILE}`);
});

Deno.test('remote URLs pass through and unknown values resolve to nothing', () => {
  assertEquals(resolveStoredImage(BUCKET, DOCS_NEW), BUCKET);
  assertEquals(resolveStoredImage(null, DOCS_NEW), null);
  assertEquals(resolveStoredImage('garbage', DOCS_NEW), null);
});

Deno.test('path tricks are never treated as a photo', () => {
  assertFalse(isStoredPhotoName('recipe-photos/../secrets.db'));
  assertFalse(isStoredPhotoName('recipe-photos/a/b.jpg'));
  assertFalse(isStoredPhotoName('recipe-photos/'));
  assertFalse(isStoredPhotoName('recipe-photos/.hidden'));
  assertEquals(photoFileName(`${DOCS_OLD}recipe-photos/..%2Fmesa.db`), null);
  assertEquals(resolveStoredImage('recipe-photos/../mesa.db', DOCS_NEW), null);
});

Deno.test('local photos are recognized in both forms', () => {
  assert(isLocalPhoto(`recipe-photos/${FILE}`));
  assert(isLocalPhoto(`${DOCS_OLD}recipe-photos/${FILE}`));
  assertFalse(isLocalPhoto(BUCKET));
  assertFalse(isLocalPhoto(null));
});

Deno.test('the migration rewrites legacy absolute paths only, and is idempotent', () => {
  assertEquals(migrateStoredImage(`${DOCS_OLD}recipe-photos/${FILE}`), `recipe-photos/${FILE}`);
  // Already migrated, remote, empty: nothing to do.
  assertEquals(migrateStoredImage(`recipe-photos/${FILE}`), null);
  assertEquals(migrateStoredImage(BUCKET), null);
  assertEquals(migrateStoredImage(null), null);
  assertEquals(migrateStoredImage('file:///tmp/elsewhere/x.jpg'), null);
  // Running it on its own output changes nothing.
  const once = migrateStoredImage(`${DOCS_OLD}recipe-photos/${FILE}`);
  assertEquals(migrateStoredImage(once), null);
});

Deno.test('the migration plan covers exactly the rows that need it', () => {
  const rows = [
    { id: 'a', imageUrl: `${DOCS_OLD}recipe-photos/a-1.jpg` },
    { id: 'b', imageUrl: 'recipe-photos/b-1.jpg' },
    { id: 'c', imageUrl: BUCKET },
    { id: 'd', imageUrl: null },
    { id: 'e', imageUrl: `${DOCS_NEW}recipe-photos/e-1.jpg` },
  ];
  assertEquals(planPhotoPathMigration(rows), [
    { id: 'a', from: `${DOCS_OLD}recipe-photos/a-1.jpg`, to: 'recipe-photos/a-1.jpg' },
    { id: 'e', from: `${DOCS_NEW}recipe-photos/e-1.jpg`, to: 'recipe-photos/e-1.jpg' },
  ]);
  const after = rows.map((r) => {
    const step = planPhotoPathMigration(rows).find((s) => s.id === r.id);
    return step ? { ...r, imageUrl: step.to } : r;
  });
  assertEquals(planPhotoPathMigration(after), []);
});
