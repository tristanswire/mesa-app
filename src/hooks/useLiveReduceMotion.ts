import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

/**
 * Reduce Motion, kept current while the screen is open. Reanimated's
 * useReducedMotion reads the setting once; this seeds from it and then
 * follows the system setting live.
 */
export function useLiveReduceMotion(): boolean {
  const initial = useReducedMotion();
  const [enabled, setEnabled] = useState(initial);
  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (!cancelled) setEnabled(value);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setEnabled);
    return () => {
      cancelled = true;
      sub.remove();
    };
  }, []);
  return enabled;
}
