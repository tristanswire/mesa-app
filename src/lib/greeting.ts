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

/** Morning 5–11, afternoon 12–16, otherwise evening (including the small hours). */
export function getTimeGreeting(now: Date): string {
  const hour = now.getHours();
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/** "Good evening, Sam" when there is a name, plain "Good evening" when there isn't. */
export function formatGreeting(now: Date, name: string | null | undefined): string {
  const greeting = getTimeGreeting(now);
  const clean = normalizeDisplayName(name);
  return clean ? `${greeting}, ${clean}` : greeting;
}

/**
 * The avatar letter, or null when there is no name (the caller then shows the
 * chef-hat icon instead).
 */
export function nameInitial(name: string | null | undefined): string | null {
  const clean = normalizeDisplayName(name);
  if (!clean) return null;
  return Array.from(clean)[0].toLocaleUpperCase();
}
