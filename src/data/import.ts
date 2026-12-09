import * as Crypto from 'expo-crypto';
import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';
import { db } from '../db/client';
import { ingredients, prepItems, recipes, recipeTags, steps, tools } from '../db/schema';
import { supabase } from '../supabase/client';
import type { ImportResponse, ParsedRecipe } from '../supabase/sharedTypes';
import { and, eq, isNotNull } from 'drizzle-orm';
import { serverErrorMessage } from '../lib/importErrors';
import { sourceUrlKey } from '../lib/sourceUrl';
import { isBucketImageUrl } from '../lib/imageMove';
import { deleteRecipePhotoFile } from '../lib/recipePhoto';
import { imageForStorage } from './recipeImage';
import { markImageMovePending, moveBucketImagesInBackground } from './imageMove';
import { saveRecipeImageFromBase64 } from './recipeImages';
import { deleteRecipe, normalizeCategory } from './recipes';
import { getCurrentUserId } from './user';

/**
 * Why an import failed, so the error state can pick its words:
 * - `no_recipe`: the service answered but found no recipe (a page with no
 *   recipe, a page it couldn't fetch, an unreadable photo). For a link the
 *   error state picks its own words from the message (lib/importErrors).
 * - `service`: rate limits, size limits, bad requests and network failures.
 *   The message is shown as is.
 * - `cancelled`: the caller aborted. Nothing to show.
 */
export type ImportFailureReason = 'no_recipe' | 'service' | 'cancelled';

export type ImportResult =
  | { success: true; recipeId: string; alreadySaved?: boolean }
  | { success: false; error: string; reason: ImportFailureReason };

const CANCELLED: ImportResult = { success: false, error: 'Import cancelled.', reason: 'cancelled' };

/**
 * The three input modes the Edge Function accepts. Exactly one per request —
 * the server rejects zero or multiple modes rather than guessing.
 */
type ImportPayload =
  | { url: string }
  | { imageBase64: string; mediaType: 'image/jpeg' }
  | { text: string };

/** Freeform text cap, mirroring the Edge Function's own limit. */
export const MAX_MANUAL_TEXT_CHARS = 20_000;

/**
 * The user-facing message from an HTTP error response (400 / 413 / 429 / 503),
 * read from the JSON body the Edge Function sends. Null when the status isn't
 * one of those or the body can't be read, so the caller keeps its generic
 * wording rather than showing something half-parsed.
 */
async function readServerErrorMessage(error: FunctionsHttpError): Promise<string | null> {
  try {
    const response = error.context as Response;
    return serverErrorMessage(response.status, await response.json());
  } catch {
    // Not JSON, or the body was already consumed.
    return null;
  }
}

/**
 * Single invoke + response path shared by all three modes. Only the request
 * body and the stored `sourceUrl` differ; parsing, error mapping, and the local
 * DB write are identical, so a fix in one mode is a fix in all three.
 *
 * `sourceUrl` is null for photo and manual imports — there is no originating
 * page. Those recipes come back with no picture, which the recipe card and
 * detail views render via the existing tinted placeholder.
 */
async function runImport(
  payload: ImportPayload,
  sourceUrl: string | null,
  signal?: AbortSignal,
): Promise<ImportResult> {
  try {
    if (signal?.aborted) return CANCELLED;
    // The guest user id doubles as the device id the Edge Function rate-limits
    // on; requests without it are rejected with a 400.
    const deviceId = await getCurrentUserId();
    const { data, error } = await supabase.functions.invoke<ImportResponse>('import-recipe', {
      body: payload,
      headers: { 'x-mesa-device': deviceId },
      signal,
    });

    // Cancel import: whatever came back, nothing is saved.
    if (signal?.aborted) return CANCELLED;

    if (error) {
      console.error('[import] function invoke error', error);
      // FunctionsFetchError means the request never reached the backend at all
      // (DNS failure, offline, or a paused Supabase project) — distinct from an
      // HTTP error response, which means we reached it but it returned 4xx/5xx.
      if (error instanceof FunctionsFetchError) {
        return {
          success: false,
          error: "Mesa's recipe service is temporarily unavailable. Please try again in a few minutes.",
          reason: 'service',
        };
      }
      // The server answers rate limits, oversize requests and bad input with
      // a message written for the user. Show it instead of the generic line.
      if (error instanceof FunctionsHttpError) {
        const message = await readServerErrorMessage(error);
        if (message) return { success: false, error: message, reason: 'service' };
      }
      return {
        success: false,
        error: 'Could not reach the recipe import service. Please try again.',
        reason: 'service',
      };
    }

    if (!data || !data.success) {
      return {
        success: false,
        error: data?.error ?? 'Could not parse the recipe.',
        reason: 'no_recipe',
      };
    }

    const recipeId = await saveRecipeToLocalDB(data.recipe, sourceUrl);
    await attachRecipeImage(recipeId, data.recipe);
    // Cancelled while saving: the user was told it was cancelled, so don't
    // leave the recipe behind (a retry would make a duplicate).
    if (signal?.aborted) {
      await deleteRecipe(recipeId).catch((e) =>
        console.error('[import] could not remove a cancelled import', e instanceof Error ? e.name : typeof e),
      );
      return CANCELLED;
    }
    return { success: true, recipeId };
  } catch (e) {
    if (signal?.aborted) return CANCELLED;
    console.error('[import] unexpected error', e);
    return { success: false, error: 'Something went wrong.', reason: 'service' };
  }
}

/**
 * The user's existing recipe for this page, if they already imported it.
 * Compared by sourceUrlKey so "www.", a trailing slash, a #recipe jump link or
 * tracking params don't sneak a duplicate past. Libraries are small, so the
 * keys are compared in memory rather than stored.
 */
async function findImportedRecipe(url: string): Promise<string | null> {
  const key = sourceUrlKey(url);
  if (!key) return null;
  const userId = await getCurrentUserId();
  const rows = await db
    .select({ id: recipes.id, sourceUrl: recipes.sourceUrl })
    .from(recipes)
    .where(and(eq(recipes.userId, userId), isNotNull(recipes.sourceUrl)));
  return rows.find((r) => sourceUrlKey(r.sourceUrl) === key)?.id ?? null;
}

export async function importRecipeFromUrl(url: string, signal?: AbortSignal): Promise<ImportResult> {
  // Importing a page twice made two identical cards. Open the saved one
  // instead (and skip the parse request entirely).
  const existing = await findImportedRecipe(url).catch(() => null);
  if (signal?.aborted) return CANCELLED;
  if (existing) return { success: true, recipeId: existing, alreadySaved: true };
  return runImport({ url }, url, signal);
}

/**
 * Photo import. `imageBase64` must already be a downscaled JPEG — see
 * `processRecipePhoto` in src/lib/photoImport.ts. The server rejects HEIC, so
 * transcoding is the client's job and is not optional on iOS.
 */
export function importRecipeFromPhoto(imageBase64: string, signal?: AbortSignal): Promise<ImportResult> {
  return runImport({ imageBase64, mediaType: 'image/jpeg' }, null, signal);
}

/** Pasted or typed text (the Import sheet's Type mode). */
export function importRecipeFromText(text: string, signal?: AbortSignal): Promise<ImportResult> {
  return runImport({ text }, null, signal);
}

async function saveRecipeToLocalDB(
  parsed: ParsedRecipe,
  sourceUrl: string | null,
): Promise<string> {
  const userId = await getCurrentUserId();
  const recipeId = Crypto.randomUUID();
  const tintKey = pickTint(recipeId);

  await db.insert(recipes).values({
    id: recipeId,
    userId,
    title: parsed.title,
    duration: parsed.duration,
    servings: parsed.servings,
    tag: parsed.tag,
    // AI-suggested but untrusted — normalize coerces unknown values to null.
    category: normalizeCategory(parsed.category),
    tintKey,
    sourceUrl,
    // The picture is attached after the rows exist (attachRecipeImage), so a
    // failed insert can't leave an orphaned file behind.
    imageUrl: null,
  });

  for (let i = 0; i < parsed.ingredients.length; i++) {
    const ing = parsed.ingredients[i];
    await db.insert(ingredients).values({
      id: `${recipeId}_ing_${i}`,
      recipeId,
      amount: ing.amount,
      name: ing.name,
      prep: ing.prep,
      orderIndex: i,
    });
  }

  // Tags arrive normalized from the server (lowercase, deduped, meal type
  // excluded). A recipe imported before tags existed simply has no rows here.
  const parsedTags = Array.isArray(parsed.tags) ? parsed.tags : [];
  for (let i = 0; i < parsedTags.length; i++) {
    await db.insert(recipeTags).values({
      id: `${recipeId}_tag_${i}`,
      recipeId,
      tag: parsedTags[i],
      orderIndex: i,
    });
  }

  for (let i = 0; i < parsed.steps.length; i++) {
    const step = parsed.steps[i];
    await db.insert(steps).values({
      id: `${recipeId}_step_${i}`,
      recipeId,
      orderIndex: i,
      segmentsJson: JSON.stringify(step.segments),
      ingredientsJson: JSON.stringify(step.ingredients),
      timersJson: JSON.stringify(step.timers),
    });
  }

  for (let i = 0; i < parsed.prepItems.length; i++) {
    const item = parsed.prepItems[i];
    await db.insert(prepItems).values({
      id: `${recipeId}_prep_${i}`,
      recipeId,
      label: item.label,
      duration: item.duration,
      defaultChecked: item.defaultChecked,
      orderIndex: i,
    });
  }

  for (let i = 0; i < parsed.tools.length; i++) {
    const tool = parsed.tools[i];
    await db.insert(tools).values({
      id: `${recipeId}_tool_${i}`,
      recipeId,
      name: tool.name,
      price: tool.price,
      partner: tool.partner,
      orderIndex: i,
    });
  }

  return recipeId;
}

/**
 * Keep the import's picture on the phone.
 *
 * - Current server: the picture arrives as base64. It is re-encoded (≤1600 px
 *   JPEG, no metadata), saved in Documents/recipe-photos/ and the row points at
 *   that file.
 * - Server deployed before that change: it sends a Storage bucket URL. That URL
 *   is stored as before and moved to the phone in the background
 *   (data/imageMove.ts), so the app and function can deploy in either order.
 *
 * Best effort: the recipe is already saved, and a picture that fails to save
 * leaves the placeholder, as a failed download always has.
 */
async function attachRecipeImage(recipeId: string, parsed: ParsedRecipe): Promise<void> {
  try {
    let imageUrl: string | null = null;
    if (parsed.imageBase64) {
      imageUrl = imageForStorage(
        await saveRecipeImageFromBase64(recipeId, parsed.imageBase64, parsed.imageMediaType),
      );
    } else if (parsed.imageUrl) {
      imageUrl = imageForStorage(parsed.imageUrl);
    }
    if (!imageUrl) return;

    try {
      await db.update(recipes).set({ imageUrl }).where(eq(recipes.id, recipeId));
    } catch (e) {
      deleteRecipePhotoFile(imageUrl);
      throw e;
    }

    if (isBucketImageUrl(imageUrl)) {
      await markImageMovePending();
      moveBucketImagesInBackground();
    }
  } catch (e) {
    console.error('[import] could not keep the recipe image', e instanceof Error ? e.name : typeof e);
  }
}

function pickTint(seed: string): 'terracotta' | 'olive' {
  const sum = seed.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
  return sum % 2 === 0 ? 'terracotta' : 'olive';
}
