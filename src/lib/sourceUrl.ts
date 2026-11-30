// Pure (no app imports) so the Deno tests in __tests__ can load it directly.

// Query params that only track where a click came from. Two links that differ
// only in these are the same recipe page.
const TRACKING_PARAM = /^(utm_\w+|fbclid|gclid|mc_cid|mc_eid|ref|ref_src|igshid|si)$/i;

/**
 * A comparable key for a recipe page URL, used to stop the same page from
 * being imported twice. Ignores scheme, "www.", case in the host, a trailing
 * slash, the #fragment (sites jump-link to the recipe card) and tracking
 * params. Returns null for something that isn't a URL.
 */
export function sourceUrlKey(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let text = raw.trim();
  if (!text) return null;
  if (!/^https?:\/\//i.test(text)) text = `https://${text}`;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (!host.includes('.')) return null;
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const params = [...url.searchParams.entries()]
    .filter(([key]) => !TRACKING_PARAM.test(key))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('&');
  return `${host}${path}${params ? `?${params}` : ''}`;
}
