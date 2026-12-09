import { and, count, desc, eq, gte, isNotNull, sql } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { db } from '../db/client';
import { cooks, recipes } from '../db/schema';
import {
  getUserPreferences,
  hasCompletedOnboarding,
  type UserPreferences,
} from './preferences';
import {
  getRecipe,
  resolveCategory,
  searchRecipeIds,
  type RecipeDetail,
  type RecipeListItem,
  type SearchRank,
} from './recipes';
import { getCurrentUserId } from './user';
import { imageForDisplay } from './recipeImage';
import { selectHomeDoors, type HomeRecipe, type HomeSelection } from '../lib/homeDoors';
import { reportHomeDataError, type HomeDataQuery } from '../monitoring/sentry';

// Sentinel that matches no real recipe — used while the current userId is loading
// from AsyncStorage. Once it resolves, the deps array re-subscribes the live query.
const NO_USER = '__no_user__';

export function useRecipesList() {
  const [userId, setUserId] = useState<string | null>(null);
  useEffect(() => {
    getCurrentUserId().then(setUserId).catch(() => setUserId(null));
  }, []);

  const query = db
    .select({
      id: recipes.id,
      title: recipes.title,
      duration: recipes.duration,
      tag: recipes.tag,
      category: recipes.category,
      tintKey: recipes.tintKey,
      imageUrl: recipes.imageUrl,
    })
    .from(recipes)
    .where(eq(recipes.userId, userId ?? NO_USER))
    // Newest first: the Recipes list reads "Recently added". createdAt has
    // one-second resolution; rowid breaks ties by insert order, as on Home.
    .orderBy(desc(recipes.createdAt), desc(sql`rowid`));

  const { data } = useLiveQuery(query, [userId]);

  // Normalised here, not at each consumer, so every card label agrees. The
  // stored picture (a file name or URL) becomes a URI an <Image> can load.
  const items = useMemo<RecipeListItem[]>(
    () =>
      (data ?? []).map((r) => ({
        ...r,
        category: resolveCategory(r.category, r.tag),
        imageUrl: imageForDisplay(r.imageUrl),
      })),
    [data],
  );

  return {
    data: items,
    ready: userId !== null && data !== undefined,
  };
}

export function useRecipeDetail(id: string | undefined) {
  const [data, setData] = useState<RecipeDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  // Bumped by reload() to refetch after an edit elsewhere (Edit Recipe).
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    // Only the first load shows the skeleton; a refetch keeps the current
    // content up and swaps it in place.
    if (version === 0) setLoading(true);
    getRecipe(id)
      .then((result) => {
        if (cancelled) return;
        setData(result);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err);
      })
      .finally(() => {
        if (cancelled) return;
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id, version]);

  return { data, loading, error, reload };
}

/** The current user's id, once AsyncStorage has answered. */
export function useCurrentUserId(): { userId: string | null; resolved: boolean } {
  const [state, setState] = useState<{ userId: string | null; resolved: boolean }>({
    userId: null,
    resolved: false,
  });
  useEffect(() => {
    getCurrentUserId()
      .then((userId) => setState({ userId, resolved: true }))
      .catch((error: unknown) => {
        // Reported like the Home data errors, then Home falls back to first-run.
        reportHomeDataError('user-id', error);
        setState({ userId: null, resolved: true });
      });
  }, []);
  return state;
}

export type { HomeRecipe };

export type HomeData = HomeSelection & {
  /**
   * False until both live queries have answered (or failed), so Home never
   * flashes the wrong state and never sits blank on a database error.
   */
  ready: boolean;
};

/**
 * Everything Home's doors read. Takes a resolved userId (Home waits for
 * useCurrentUserId first) so the live queries never run against a placeholder
 * user and report an empty library on the way in. Live, so finishing a cook or
 * importing a recipe updates Home without a reload. Selection rules live in
 * lib/homeDoors (tested there).
 */
export function useHomeData(userId: string): HomeData {
  const recipeQuery = db
    .select({ id: recipes.id, title: recipes.title, duration: recipes.duration })
    .from(recipes)
    .where(eq(recipes.userId, userId))
    // createdAt has one-second resolution; rowid breaks ties by insert order.
    .orderBy(desc(recipes.createdAt), desc(sql`rowid`));
  const recipeResult = useLiveQuery(recipeQuery, [userId]);

  const cookQuery = db
    .select({ recipeId: cooks.recipeId })
    .from(cooks)
    .where(and(eq(cooks.userId, userId), isNotNull(cooks.completedAt)))
    .orderBy(desc(cooks.completedAt), desc(sql`rowid`));
  const cookResult = useLiveQuery(cookQuery, [userId]);

  // A failed query still counts as answered (Home renders from what it has).
  // It is reported from an effect right after that render, once per query for
  // the life of the screen: the live query re-runs on every table change and
  // would otherwise re-report.
  useReportOnce('recipes', recipeResult.error);
  useReportOnce('cooks', cookResult.error);

  const answered = (r: { updatedAt?: Date; error?: unknown }) =>
    r.updatedAt !== undefined || r.error !== undefined;
  const ready = answered(recipeResult) && answered(cookResult);
  const recipeRows = recipeResult.data;
  const cookRows = cookResult.data;

  return useMemo<HomeData>(
    () => ({ ...selectHomeDoors(recipeRows ?? [], cookRows ?? []), ready }),
    [recipeRows, cookRows, ready],
  );
}

function useReportOnce(query: HomeDataQuery, error: unknown): void {
  const reported = useRef(false);
  useEffect(() => {
    if (error === undefined || reported.current) return;
    reported.current = true;
    reportHomeDataError(query, error);
  }, [query, error]);
}

// Reactive Profile stats. Recomputes whenever any row in the cooks table changes
// (drizzle-orm's useLiveQuery wraps a SQLite update listener). Only counts cooks
// with completedAt set — see cooks.ts getProfileStats for the same rule.
const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export function useProfileStats() {
  const [userId, setUserId] = useState<string | null>(null);
  useEffect(() => {
    getCurrentUserId().then(setUserId).catch(() => setUserId(null));
  }, []);

  const effectiveUserId = userId ?? NO_USER;
  const completedFilter = and(eq(cooks.userId, effectiveUserId), isNotNull(cooks.completedAt));
  const oneWeekAgo = new Date(Date.now() - ONE_WEEK_MS).toISOString();

  const totalQuery = db.select({ count: count() }).from(cooks).where(completedFilter);
  const uniqueQuery = db.selectDistinct({ recipeId: cooks.recipeId }).from(cooks).where(completedFilter);
  const weekQuery = db
    .select({ count: count() })
    .from(cooks)
    .where(and(completedFilter, gte(cooks.startedAt, oneWeekAgo)));

  const { data: totalData } = useLiveQuery(totalQuery, [userId]);
  const { data: uniqueData } = useLiveQuery(uniqueQuery, [userId]);
  const { data: weekData } = useLiveQuery(weekQuery, [userId]);

  return {
    totalCooks: totalData?.[0]?.count ?? 0,
    uniqueRecipes: uniqueData?.length ?? 0,
    cooksThisWeek: weekData?.[0]?.count ?? 0,
    ready: userId !== null,
  };
}

// Preferences change rarely. Skip useLiveQuery — Profile re-fetches on focus
// when navigating back from an edit screen (see ProfileScreen useFocusEffect).
export function useUserPreferences() {
  const [data, setData] = useState<UserPreferences | null>(null);

  const refresh = useCallback(() => {
    getUserPreferences()
      .then(setData)
      .catch((err) => console.error('[useUserPreferences] read failed', err));
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { data, refresh };
}

// `complete === null` means we're still loading the flag — gate routing on this.
export function useOnboardingComplete() {
  const [complete, setComplete] = useState<boolean | null>(null);

  const refresh = useCallback(() => {
    hasCompletedOnboarding()
      .then(setComplete)
      .catch((err) => {
        console.error('[useOnboardingComplete] read failed', err);
        setComplete(false);
      });
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { complete, refresh };
}

/** Long enough to skip the intermediate states of a fast typist. */
const SEARCH_DEBOUNCE_MS = 150;

/**
 * Ranked search results for `query`.
 *
 * Returns null for an empty query, meaning "no search applied" — distinct from
 * an empty Map, which means "searched, matched nothing". The screen needs to
 * tell those apart to decide between showing everything and showing none.
 *
 * Previous results are held while a new query debounces rather than cleared, so
 * the grid doesn't flash the full library between keystrokes.
 */
export function useRecipeSearch(query: string): Map<string, SearchRank> | null {
  const [results, setResults] = useState<Map<string, SearchRank> | null>(null);

  useEffect(() => {
    const term = query.trim();
    if (!term) {
      setResults(null);
      return;
    }

    let cancelled = false;
    const handle = setTimeout(() => {
      searchRecipeIds(term)
        .then((found) => {
          if (!cancelled) setResults(found);
        })
        .catch((e) => {
          console.error('[useRecipeSearch] search failed', e);
          // An empty Map, not null — a failed search shows no matches rather
          // than silently showing the whole library as if nothing was typed.
          if (!cancelled) setResults(new Map());
        });
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [query]);

  return results;
}
