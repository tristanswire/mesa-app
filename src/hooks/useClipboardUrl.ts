import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useState } from 'react';

// Permissive: matches http(s)://... or a bare domain of any depth
// (example.com/..., cooking.example.co.uk/...). The Import sheet checks the
// result with isValidRecipeLink; the Edge Function normalizes missing protocols.
const URL_PATTERN = /^(https?:\/\/[^\s]+|(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(?::\d+)?(?:[/?#][^\s]*)?)/;

export function extractUrl(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  if (trimmed.length > 2000) return null;

  const match = trimmed.match(URL_PATTERN);
  return match ? match[0] : null;
}

/**
 * Whether the clipboard holds a link, checked without reading it.
 *
 * Reading the clipboard (getStringAsync) makes iOS show "Mesa would like to
 * paste from…" every time the Import sheet opened. `hasUrlAsync` only asks
 * whether a URL is there, which iOS answers without a prompt. The link itself
 * is read by the system paste button inside the Import sheet's link field, also
 * prompt-free because the user's tap is the permission.
 */
export function useClipboardUrl() {
  const [hasUrl, setHasUrl] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const check = useCallback(async () => {
    try {
      setHasUrl(Clipboard.isPasteButtonAvailable && (await Clipboard.hasUrlAsync()));
    } catch (e) {
      console.error('[useClipboardUrl] check failed:', e);
      setHasUrl(false);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    check();
  }, [check]);

  return { hasUrl, loaded, refresh: check };
}
