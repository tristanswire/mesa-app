// Pure (no app imports) so the Deno tests in __tests__ can load it directly.
// Rules for the cooking flow: Recipe Detail's servings options, Prep Mode's
// wait badges and task text, and the saved ingredient / prep checks.

/** The three servings choices on Recipe Detail, as multiples of the recipe's yield. */
export const SERVING_SCALES = [0.5, 1, 1.5] as const;
export type ServingScale = (typeof SERVING_SCALES)[number];

export type ServingOption = {
  scale: ServingScale;
  /** Servings at this scale, or null when the recipe has no yield (label "½x" etc.). */
  servings: number | null;
};

/** Options for a recipe yield; a missing or non-positive yield gives null servings. */
export function servingOptions(recipeServings: number | null | undefined): ServingOption[] {
  const base = typeof recipeServings === 'number' && recipeServings > 0 ? recipeServings : null;
  return SERVING_SCALES.map((scale) => ({ scale, servings: base === null ? null : base * scale }));
}

/** The multiplier label used when there's no yield to count servings from. */
export const SCALE_LABELS: Record<ServingScale, string> = { 0.5: '½x', 1: '1x', 1.5: '1.5x' };

/**
 * Minutes in a prep task's wait time ("15 min", "1 hr", "1 hour 30 minutes",
 * "PT20M"), rounded to whole minutes; null when there's no usable time.
 */
export function prepWaitMinutes(duration: string | null | undefined): number | null {
  if (!duration) return null;
  const text = duration.trim().toLowerCase();
  if (!text) return null;

  const iso = text.match(/^pt(?:(\d+(?:\.\d+)?)h)?(?:(\d+(?:\.\d+)?)m)?$/);
  if (iso && (iso[1] || iso[2])) {
    const total = Number(iso[1] ?? 0) * 60 + Number(iso[2] ?? 0);
    return total > 0 ? Math.round(total) : null;
  }

  let total = 0;
  let found = false;
  const re = /(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)\b/g;
  for (const m of text.matchAll(re)) {
    found = true;
    const n = Number(m[1]);
    total += m[2].startsWith('h') ? n * 60 : n;
  }
  if (!found) {
    // A bare number reads as minutes ("15").
    const bare = text.match(/^(\d+(?:\.\d+)?)$/);
    if (!bare) return null;
    total = Number(bare[1]);
  }
  return total > 0 ? Math.round(total) : null;
}

export type TaskPart = { text: string; amount: boolean };

/**
 * A prep task as text runs, with the ingredient amount set inside the
 * sentence after the verb: ("Grate garlic", "2 cloves") →
 * "Grate " + **"2 cloves"** + " garlic". With no amount, or a one-word label,
 * the label is one plain run (an amount there is put after it).
 */
export function prepTaskParts(label: string, amount: string | null | undefined): TaskPart[] {
  const text = label.trim();
  const qty = amount?.trim();
  if (!qty) return [{ text, amount: false }];
  const space = text.indexOf(' ');
  if (space < 0) return [{ text: `${text} `, amount: false }, { text: qty, amount: true }];
  return [
    { text: text.slice(0, space + 1), amount: false },
    { text: qty, amount: true },
    { text: text.slice(space), amount: false },
  ];
}

export type CheckMap = Record<string, true>;

/**
 * Read stored checks: a JSON array of checked ids. Returns null when nothing
 * usable is stored (never saved, or unreadable), so the caller can fall back
 * to its defaults.
 */
export function parseStoredChecks(raw: string | null | undefined): CheckMap | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const out: CheckMap = {};
    for (const id of parsed) if (typeof id === 'string' && id) out[id] = true;
    return out;
  } catch {
    return null;
  }
}

/** Serialize checks as a sorted JSON array of the checked ids. */
export function serializeChecks(checks: Record<string, boolean | undefined>): string {
  return JSON.stringify(
    Object.keys(checks)
      .filter((id) => checks[id])
      .sort(),
  );
}

/** Flip one id, returning a new map without unchecked entries. */
export function toggleCheck(checks: CheckMap, id: string): CheckMap {
  const next: CheckMap = { ...checks };
  if (next[id]) delete next[id];
  else next[id] = true;
  return next;
}

/** How many of `ids` are checked (stale ids from an edited recipe don't count). */
export function countChecked(checks: CheckMap, ids: readonly string[]): number {
  return ids.reduce((n, id) => (checks[id] ? n + 1 : n), 0);
}
