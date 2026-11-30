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
