import { useCallback, useEffect, useRef, useState } from 'react';
import { loadChecks, saveChecks, type CheckKind } from '../data/checks';
import { toggleCheck, type CheckMap } from '../lib/cookFlow';

/**
 * A recipe's saved checks of one kind. `defaults` applies only when nothing
 * was ever saved for this recipe (Prep Mode's pre-checked tasks). Every toggle
 * is saved at once. Until the saved value loads, nothing is checked and
 * `loaded` is false; a toggle made in that moment is replayed on top of the
 * saved checks when they arrive, so it never wipes them.
 */
export function useSavedChecks(
  kind: CheckKind,
  recipeId: string | undefined,
  defaults?: CheckMap,
): { checks: CheckMap; toggle: (id: string) => void; loaded: boolean } {
  const [checks, setChecksState] = useState<CheckMap>({});
  // The latest checks, so a toggle reads and saves the same value it sets.
  const checksRef = useRef<CheckMap>({});
  const setChecks = (next: CheckMap) => {
    checksRef.current = next;
    setChecksState(next);
  };
  const [loaded, setLoadedState] = useState(false);
  const loadedRef = useRef(false);
  const setLoaded = (value: boolean) => {
    loadedRef.current = value;
    setLoadedState(value);
  };
  // Ids toggled before the saved checks loaded, in order.
  const early = useRef<string[]>([]);
  const defaultsRef = useRef(defaults);
  defaultsRef.current = defaults;

  useEffect(() => {
    if (!recipeId) return;
    let cancelled = false;
    early.current = [];
    setLoaded(false);
    setChecks({});
    loadChecks(kind, recipeId).then((saved) => {
      if (cancelled) return;
      let next = saved ?? defaultsRef.current ?? {};
      for (const id of early.current) next = toggleCheck(next, id);
      setChecks(next);
      if (early.current.length > 0) void saveChecks(kind, recipeId, next);
      early.current = [];
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [kind, recipeId]);

  const toggle = useCallback(
    (id: string) => {
      if (!recipeId) return;
      const next = toggleCheck(checksRef.current, id);
      setChecks(next);
      if (loadedRef.current) void saveChecks(kind, recipeId, next);
      else early.current.push(id);
    },
    // setChecks only touches a ref and a state setter, both stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [kind, recipeId],
  );

  return { checks, toggle, loaded };
}
