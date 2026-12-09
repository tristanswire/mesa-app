// Which import-service failures carry a message written for the user.
//
// The Edge Function answers 400 (bad request), 413 (too large), 429 (rate
// limit) and 503 (can't count usage) with `{ success: false, error: "..." }`
// where `error` is already user-facing. Anything else (a 500, a relay error)
// is not trusted to be, and falls back to the app's generic wording.

const USER_FACING_STATUSES: ReadonlySet<number> = new Set([400, 413, 429, 503]);

/**
 * The server's message for an HTTP error response, or null when the status isn't
 * one of the user-facing ones or the body has no usable `error` string.
 */
export function serverErrorMessage(status: number, body: unknown): string | null {
  if (!USER_FACING_STATUSES.has(status)) return null;
  if (typeof body !== 'object' || body === null) return null;
  const text = (body as { error?: unknown }).error;
  if (typeof text !== 'string') return null;
  const trimmed = text.trim();
  return trimmed.length > 0 ? trimmed : null;
}

// ── Link imports ──────────────────────────────────────────────────────────

/**
 * Why a link import failed, as the error sheet words it:
 * - `no_recipe`: the page loaded but had no recipe Mesa could read.
 * - `page_unreachable`: the page couldn't be opened (the fetch failed, the
 *   site blocked it, a bad status, or the page was too large).
 * - `invalid_link`: the link itself isn't a usable web address.
 */
export type LinkFailureCause = 'no_recipe' | 'page_unreachable' | 'invalid_link';

// The service's wording for these cases (supabase/functions/import-recipe).
const PAGE_UNREACHABLE_PREFIX = "we couldn't load that page";
const INVALID_LINK_MESSAGES: ReadonlySet<string> = new Set([
  "that doesn't look like a valid url.",
  'missing or invalid url.',
]);

/** Sorts the service's message for a failed link import into a cause. */
export function classifyLinkFailure(message: string): LinkFailureCause {
  const normalized = message.trim().toLowerCase().replace(/[‘’]/g, "'");
  if (normalized.startsWith(PAGE_UNREACHABLE_PREFIX)) return 'page_unreachable';
  if (INVALID_LINK_MESSAGES.has(normalized)) return 'invalid_link';
  return 'no_recipe';
}

/** Headline and body for each link failure cause. */
export const LINK_FAILURE_COPY: Record<LinkFailureCause, { title: string; body: string }> = {
  no_recipe: {
    title: 'No recipe found.',
    body: "That page didn't have a recipe Mesa could read. A photo or the pasted text usually works.",
  },
  page_unreachable: {
    title: "Couldn't open that page.",
    body: "The site didn't load for Mesa. Check the link, or try a photo or the pasted text.",
  },
  invalid_link: {
    title: "That link doesn't look right.",
    body: 'Check the link and try again.',
  },
};

const MAX_LINK_LENGTH = 2000;
// One DNS label: letters, digits and inner hyphens, at most 63 characters.
const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;
// The last label: letters (or an IDN's xn-- form), at least two.
const TOP_LEVEL = /^(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/i;

/**
 * Whether text is a web address worth sending: an optional http(s) scheme,
 * a host of at least two labels ending in a real-looking top-level domain,
 * an optional port, and no spaces. Checked before the request goes out so a
 * typo gets its own message without a round trip.
 */
export function isValidRecipeLink(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > MAX_LINK_LENGTH || /\s/.test(trimmed)) return false;

  const schemeMatch = trimmed.match(/^([a-z][a-z0-9+.-]*):\/\//i);
  if (schemeMatch && !/^https?$/i.test(schemeMatch[1])) return false;
  const rest = schemeMatch ? trimmed.slice(schemeMatch[0].length) : trimmed;

  const authority = rest.split(/[/?#]/, 1)[0];
  // No user:password@ part: a link to a recipe never needs one.
  if (!authority || authority.includes('@')) return false;

  const portMatch = authority.match(/:(\d*)$/);
  if (portMatch) {
    const port = Number(portMatch[1]);
    if (!portMatch[1] || port < 1 || port > 65535) return false;
  }
  const host = portMatch ? authority.slice(0, -portMatch[0].length) : authority;
  const labels = host.replace(/\.$/, '').split('.');
  if (labels.length < 2) return false;
  if (!labels.every((label) => LABEL.test(label))) return false;
  return TOP_LEVEL.test(labels[labels.length - 1]);
}
