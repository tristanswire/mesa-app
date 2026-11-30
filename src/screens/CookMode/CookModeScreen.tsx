import { useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { startCook } from '../../data/cooks';
import { getCookModeTheme, setCookModeTheme } from '../../data/preferences';
import type { MainStackParamList } from '../../navigation/types';
import { colors } from '../../theme';
import { CookModeView, type CookModeTheme } from './CookModeView';
import {
  loadCookTextSize,
  saveCookTextSize,
  type CookTextSize,
} from './textSize';

type Route = RouteProp<MainStackParamList, 'CookMode'>;

export function CookModeScreen() {
  const route = useRoute<Route>();
  // Cook Mode opens in Pine dark. The light/dark toggle is remembered (in
  // preferences) and applies from the next cook on; the system appearance is
  // deliberately not consulted. `themeLoaded` holds the first paint until the
  // saved choice is read, so a user who picked light never sees a Pine flash.
  const [theme, setTheme] = useState<CookModeTheme>('dark');
  const [themeLoaded, setThemeLoaded] = useState(false);
  const [cookId, setCookId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getCookModeTheme()
      .then((saved) => {
        if (!cancelled && saved) setTheme(saved);
      })
      .catch((e) => console.error('[cookmode] failed to load theme', e))
      .finally(() => {
        if (!cancelled) setThemeLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleToggleTheme = () => {
    const next: CookModeTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    setCookModeTheme(next).catch((e) => console.error('[cookmode] failed to save theme', e));
  };

  // Step-text size persists across sessions (a user who needs XL needs it every
  // time). Starts at 'M' and is replaced once the stored value loads.
  const [textSize, setTextSizeState] = useState<CookTextSize>('M');
  useEffect(() => {
    let cancelled = false;
    loadCookTextSize().then((size) => {
      if (!cancelled) setTextSizeState(size);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSetTextSize = (size: CookTextSize) => {
    setTextSizeState(size);
    void saveCookTextSize(size);
  };

  // A cook record is created when this screen mounts — matches the user's intent
  // ("I'm cooking this now"). Incomplete cooks are tracked separately from the
  // Profile completed-cook stats; see src/data/cooks.ts.
  useEffect(() => {
    let cancelled = false;
    startCook(route.params.recipeId)
      .then((id) => {
        if (!cancelled) setCookId(id);
      })
      .catch((e) => console.error('[cookmode] failed to start cook record', e));
    return () => {
      cancelled = true;
    };
  }, [route.params.recipeId]);

  if (!cookId || !themeLoaded) {
    return <View style={{ flex: 1, backgroundColor: theme === 'dark' ? colors.pine : colors.cream }} />;
  }

  return (
    <CookModeView
      recipeId={route.params.recipeId}
      initialStepIndex={route.params.stepIndex}
      scale={route.params.scale ?? 1}
      theme={theme}
      cookId={cookId}
      onToggleTheme={handleToggleTheme}
      textSize={textSize}
      onSetTextSize={handleSetTextSize}
    />
  );
}
