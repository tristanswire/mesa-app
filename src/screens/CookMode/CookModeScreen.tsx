import { useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import React, { useEffect, useState } from 'react';
import { useColorScheme, View } from 'react-native';
import { startCook } from '../../data/cooks';
import { getCookModeTheme, setCookModeTheme } from '../../data/preferences';
import type { MainStackParamList } from '../../navigation/types';
import { cookPalettes } from '../../theme';
import { CookModeView, type CookModeTheme } from './CookModeView';
import {
  loadCookTextSize,
  nextCookTextSize,
  saveCookTextSize,
  type CookTextSize,
} from './textSize';

type Route = RouteProp<MainStackParamList, 'CookMode'>;

export function CookModeScreen() {
  const route = useRoute<Route>();
  // Until the user taps the theme toggle, Cook Mode follows the phone's
  // appearance (dark = Ink, light = Light), live. Once they tap it, their
  // choice is saved in preferences and used for every later cook. `themeLoaded`
  // holds the first paint until the saved choice is read, so a user who picked
  // one never sees a flash of the other.
  const systemScheme = useColorScheme();
  const systemTheme: CookModeTheme = systemScheme === 'light' ? 'light' : 'dark';
  const [savedTheme, setSavedTheme] = useState<CookModeTheme | null>(null);
  const [themeLoaded, setThemeLoaded] = useState(false);
  const theme = savedTheme ?? systemTheme;
  const [cookId, setCookId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getCookModeTheme()
      .then((saved) => {
        if (!cancelled && saved) setSavedTheme(saved);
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
    setSavedTheme(next);
    setCookModeTheme(next).catch((e) => console.error('[cookmode] failed to save theme', e));
  };

  // Step-text size (the Aa button) persists across sessions: a user who needs
  // 32 needs it every time. Like the theme, the first paint waits for the
  // stored value (or a migrated M/L/XL), so the step never jumps from 24.
  const [textSize, setTextSizeState] = useState<CookTextSize>(24);
  const [textSizeLoaded, setTextSizeLoaded] = useState(false);
  useEffect(() => {
    let cancelled = false;
    loadCookTextSize()
      .then((size) => {
        if (!cancelled) setTextSizeState(size);
      })
      .finally(() => {
        if (!cancelled) setTextSizeLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCycleTextSize = () => {
    const next = nextCookTextSize(textSize);
    setTextSizeState(next);
    void saveCookTextSize(next);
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

  if (!cookId || !themeLoaded || !textSizeLoaded) {
    return <View style={{ flex: 1, backgroundColor: cookPalettes[theme].background }} />;
  }

  return (
    <CookModeView
      recipeId={route.params.recipeId}
      initialStepIndex={route.params.stepIndex}
      scale={route.params.scale ?? 1}
      units={route.params.units}
      theme={theme}
      cookId={cookId}
      onToggleTheme={handleToggleTheme}
      textSize={textSize}
      onCycleTextSize={handleCycleTextSize}
    />
  );
}
