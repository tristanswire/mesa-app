import { useEffect, useState } from 'react';
import { getTimeGreeting } from '../lib/greeting';

const REFRESH_MS = 60_000;

/**
 * A `Date` for greeting the user, kept fresh only while `active`.
 *
 * Tabs stay mounted, so a time read once at mount goes stale: open Mesa at
 * 11:50, come back at 12:10, and it would still say "morning". While active
 * (the screen is focused) the value is refreshed on gaining focus and then
 * once a minute. It is replaced only when the greeting it produces would
 * change, so a quiet minute doesn't re-render the screen.
 */
export function useGreetingTime(active: boolean): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (!active) return;

    const refresh = () => {
      const next = new Date();
      setNow((prev) => (getTimeGreeting(prev) === getTimeGreeting(next) ? prev : next));
    };

    refresh();
    const id = setInterval(refresh, REFRESH_MS);
    return () => clearInterval(id);
  }, [active]);

  return now;
}
