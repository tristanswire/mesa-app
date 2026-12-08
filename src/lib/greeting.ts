// Greeting and display-name formatting. Pure (no React Native, no database) so
// it can be unit-tested under Deno; the screens only wire it to state.

/** First-name field cap — long enough for any real name, short enough for a header. */
export const MAX_DISPLAY_NAME_LENGTH = 30;

/**
 * What the user typed, cleaned for storage: trimmed, inner whitespace runs
 * collapsed, capped at MAX_DISPLAY_NAME_LENGTH characters. Blank input returns
 * null, which means "no name" everywhere downstream.
 *
 * The cap counts code points, not UTF-16 units, so an emoji or accented
 * letter is never cut in half.
 */
export function normalizeDisplayName(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const collapsed = raw.trim().replace(/\s+/g, ' ');
  if (collapsed.length === 0) return null;
  const capped = Array.from(collapsed).slice(0, MAX_DISPLAY_NAME_LENGTH).join('').trim();
  return capped.length > 0 ? capped : null;
}

export type TimeWord = 'Morning' | 'Afternoon' | 'Evening';

/** Morning before 12:00, Afternoon 12:00–16:59, Evening from 17:00. */
export function getTimeWord(now: Date): TimeWord {
  const hour = now.getHours();
  if (hour < 12) return 'Morning';
  if (hour < 17) return 'Afternoon';
  return 'Evening';
}

/**
 * Home's greeting line: "Evening, Sam. Where to?" with a name and
 * "Evening. Where to?" without one. `ending` is the state-specific question
 * ("Where to?", "Ready to cook?", "Add your first recipe.").
 */
export function formatHomeGreeting(
  now: Date,
  name: string | null | undefined,
  ending: string,
): string {
  const word = getTimeWord(now);
  const clean = normalizeDisplayName(name);
  return clean ? `${word}, ${clean}. ${ending}` : `${word}. ${ending}`;
}

/**
 * The Profile avatar letter, or null when there is no name (Profile then shows
 * the chef-hat icon instead).
 */
export function nameInitial(name: string | null | undefined): string | null {
  const clean = normalizeDisplayName(name);
  if (!clean) return null;
  return Array.from(clean)[0].toLocaleUpperCase();
}
