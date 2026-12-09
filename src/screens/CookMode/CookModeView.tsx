import * as Haptics from 'expo-haptics';
import { ImpactFeedbackStyle } from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { ArrowRight, ChevronLeft, SlidersHorizontal } from 'lucide-react-native';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { ActionSheetIOS, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton } from '../../components/IconButton';
import { Text } from '../../components/Text';
import { CookStepPane, type PaneTheme } from './CookStepPane';
import { completeCook } from '../../data/cooks';
import { useRecipeDetail } from '../../data/hooks';
import { getUserPreferences, type MeasurementSystem } from '../../data/preferences';
import type { MainStackParamList } from '../../navigation/types';
import type { ColorToken } from '../../theme';
import { colors } from '../../theme';
import { COOK_TEXT_SCALE, COOK_TEXT_SIZE_LABELS, type CookTextSize } from './textSize';
import { useTimerManager } from './useTimerManager';

// Light mirrors dark one for one: Ink -> Cream background, Cream -> Ink text,
// muteOnDark -> Mute labels, Clay -> Terracotta accents, Cream tints -> Ink
// tints, and the 8% / 10% Cream surfaces -> Oat. Terracotta (the Next button
// and the running timer) is the same in both.
type CookTheme = {
  background: string;
  statusBarStyle: 'light' | 'dark';
  /** Exit, the step counter and the settings icon. */
  labelColor: ColorToken;
  /** Recipe label, card labels, the current dot and chip amounts. */
  accentColor: ColorToken;
  dotDone: string;
  dotUpcoming: string;
  prevBorder: string;
  prevIcon: string;
  pane: PaneTheme;
};

const THEMES: Record<'dark' | 'light', CookTheme> = {
  dark: {
    background: colors.ink,
    statusBarStyle: 'light',
    labelColor: 'muteOnDark', // 10.05:1 on Ink
    accentColor: 'clay', // 6.13:1 on Ink
    dotDone: 'rgba(247, 242, 234, 0.55)',
    dotUpcoming: 'rgba(247, 242, 234, 0.2)',
    prevBorder: 'rgba(247, 242, 234, 0.4)',
    prevIcon: colors.cream,
    pane: {
      bodyTextColor: 'cream', // 15.22:1
      accentColor: 'clay', // 4.95:1 on the 8% card
      cardBackground: 'rgba(247, 242, 234, 0.08)',
      cardTextColor: 'muteOnDark', // 8.11:1 on the 8% card
      chip: {
        // 10%, not the board's 12%: Clay amounts on a 12% chip are 4.34:1,
        // under AA; at 10% they are 4.66:1 (Cream names 11.56:1).
        background: 'rgba(247, 242, 234, 0.1)',
        amount: 'clay',
        name: 'cream',
      },
      timerTheme: 'dark',
      timerOutlined: true,
      fadeColor: ['rgba(31, 28, 25, 0)', 'rgba(31, 28, 25, 1)'],
    },
  },
  light: {
    background: colors.cream,
    statusBarStyle: 'dark',
    labelColor: 'mute', // 6.62:1 on Cream
    accentColor: 'terracotta', // 6.97:1 on Cream
    dotDone: 'rgba(31, 28, 25, 0.55)',
    dotUpcoming: 'rgba(31, 28, 25, 0.2)',
    prevBorder: 'rgba(31, 28, 25, 0.4)',
    prevIcon: colors.ink,
    pane: {
      bodyTextColor: 'ink', // 15.22:1
      accentColor: 'terracotta', // 5.81:1 on Oat
      cardBackground: colors.oat,
      cardTextColor: 'mute', // 5.52:1 on Oat (the old inkMuted preview was 2.78:1)
      chip: { background: colors.oat, amount: 'terracotta', name: 'ink' },
      timerTheme: 'light',
      timerOutlined: false,
      fadeColor: ['rgba(247, 242, 234, 0)', 'rgba(247, 242, 234, 1)'],
    },
  },
};

/** Top padding below the safe-area inset, matching Home. */
const TOP_BELOW_INSET = 15;
const SIDE = 24;

// Swipe must be deliberate: commit on either enough horizontal travel OR a
// fast flick in the same direction. Distance is a fraction of screen width so
// the feel is consistent across device sizes; velocity catches quick flicks
// that never travel far.
const SWIPE_COMMIT_FRACTION = 0.3;
const SWIPE_COMMIT_VELOCITY = 500;

/** Slide duration on commit. Fast enough not to delay a cook mid-task. */
const SLIDE_DURATION_MS = 280;

/**
 * Drag past the first/last step is damped rather than blocked outright, so the
 * edge reads as "nothing there" instead of a frozen screen.
 */
const EDGE_RESISTANCE = 0.25;

export type CookModeTheme = 'dark' | 'light';

export type CookModeViewProps = {
  recipeId: string;
  initialStepIndex?: number;
  /** Session-only serving multiplier from Recipe Detail; 1 means unscaled. */
  scale?: number;
  theme: CookModeTheme;
  cookId: string;
  onToggleTheme?: () => void;
  textSize: CookTextSize;
  onSetTextSize: (size: CookTextSize) => void;
};

export function CookModeView({
  recipeId,
  initialStepIndex = 0,
  scale = 1,
  theme,
  cookId,
  onToggleTheme,
  textSize,
  onSetTextSize,
}: CookModeViewProps) {
  useKeepAwake();

  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();
  const insets = useSafeAreaInsets();
  const tc = THEMES[theme];

  const { data: recipe, loading } = useRecipeDetail(recipeId);
  const { timers, startTimer, cancelTimer, dismissCompletedTimer } = useTimerManager();

  const showSettings = useCallback(() => {
    // Fixed option order so the index→action mapping below stays stable. The
    // current text size is marked with a checkmark.
    const sizeLabel = (size: CookTextSize) =>
      `Text size: ${COOK_TEXT_SIZE_LABELS[size]}${textSize === size ? '  ✓' : ''}`;
    ActionSheetIOS.showActionSheetWithOptions(
      {
        options: [
          'Cancel',
          theme === 'dark' ? 'Switch to light' : 'Switch to dark',
          sizeLabel('M'),
          sizeLabel('L'),
          sizeLabel('XL'),
        ],
        cancelButtonIndex: 0,
        title: 'Cook settings',
        userInterfaceStyle: theme,
      },
      (buttonIndex) => {
        if (buttonIndex === 1) onToggleTheme?.();
        else if (buttonIndex === 2) onSetTextSize('M');
        else if (buttonIndex === 3) onSetTextSize('L');
        else if (buttonIndex === 4) onSetTextSize('XL');
      },
    );
  }, [theme, textSize, onSetTextSize, onToggleTheme]);

  const [stepIndex, setStepIndex] = useState(initialStepIndex);
  const { width: screenWidth } = useWindowDimensions();

  // Ingredient chips are stored as pre-rendered display strings, so the
  // US/Metric preference has to be applied at render time. Read once on mount,
  // mirroring RecipeDetailScreen; the toggle itself lives there.
  const [system, setSystem] = useState<MeasurementSystem>('imperial');
  useEffect(() => {
    let cancelled = false;
    getUserPreferences()
      .then((prefs) => {
        if (!cancelled) setSystem(prefs.measurementSystem);
      })
      .catch((e) => console.error('[cookmode] failed to read measurement pref', e));
    return () => {
      cancelled = true;
    };
  }, []);

  // Horizontal offset of the 3-pane row. 0 = current step centered; -width =
  // next step centered; +width = previous step centered.
  const translateX = useSharedValue(0);

  // Gesture worklets run on the UI thread and can't read React state, so the
  // bounds they need are mirrored into shared values.
  const stepIndexSV = useSharedValue(initialStepIndex);
  const lastIndexSV = useSharedValue(0);
  const widthSV = useSharedValue(screenWidth);

  useEffect(() => {
    widthSV.value = screenWidth;
  }, [screenWidth, widthSV]);

  useEffect(() => {
    stepIndexSV.value = stepIndex;
  }, [stepIndex, stepIndexSV]);

  /**
   * Reset the row offset *after* the step index changes, not inside the
   * animation callback. When the slide finishes, the row sits at ∓width with
   * the incoming pane visually centered; once stepIndex updates, that pane is
   * re-rendered at offset 0, so setting translateX back to 0 here is a no-op
   * visually. Resetting earlier would flash the outgoing step for one frame.
   */
  useLayoutEffect(() => {
    translateX.value = 0;
  }, [stepIndex, translateX]);

  const goToStep = useCallback((delta: 1 | -1) => {
    setStepIndex((i) => i + delta);
  }, []);

  /**
   * Animate the row one step in `direction`, then commit the index change.
   * Shared by the gesture and the Previous/Next buttons so both produce the
   * identical transition.
   */
  const slideTo = useCallback(
    (direction: 1 | -1) => {
      'worklet';
      translateX.value = withTiming(
        -direction * widthSV.value,
        { duration: SLIDE_DURATION_MS, easing: Easing.out(Easing.cubic) },
        (finished) => {
          if (finished) runOnJS(goToStep)(direction);
        },
      );
    },
    [translateX, widthSV, goToStep],
  );

  const swipeGesture = useMemo(
    () =>
      Gesture.Pan()
        // Only claim the gesture after a deliberate horizontal move; fail on
        // vertical movement so the ScrollView keeps long step text scrollable.
        // Activation needs 16px of horizontal travel, so a stationary tap on a
        // timer chip is never captured — the chip's Pressable still fires.
        .activeOffsetX([-16, 16])
        .failOffsetY([-12, 12])
        .onUpdate((e) => {
          const atFirst = stepIndexSV.value === 0;
          const atLast = stepIndexSV.value === lastIndexSV.value;
          const dx = e.translationX;
          // Damp drags that would move past either end — there is no pane to
          // reveal, so the row rubber-bands instead of tracking the finger.
          const pastEdge = (dx > 0 && atFirst) || (dx < 0 && atLast);
          translateX.value = pastEdge ? dx * EDGE_RESISTANCE : dx;
        })
        .onEnd((e) => {
          const atFirst = stepIndexSV.value === 0;
          const atLast = stepIndexSV.value === lastIndexSV.value;
          const dx = e.translationX;
          const vx = e.velocityX;
          const commitDistance = widthSV.value * SWIPE_COMMIT_FRACTION;

          const swipedLeft = dx <= -commitDistance || (dx < 0 && vx <= -SWIPE_COMMIT_VELOCITY);
          const swipedRight = dx >= commitDistance || (dx > 0 && vx >= SWIPE_COMMIT_VELOCITY);

          // Boundaries: never past the last step (finishing the cook stays a
          // deliberate button tap, not an over-swipe) and never before step 1.
          if (swipedLeft && !atLast) {
            slideTo(1);
          } else if (swipedRight && !atFirst) {
            slideTo(-1);
          } else {
            // Not committed (or blocked at an edge) — settle back to center.
            translateX.value = withSpring(0, { damping: 20, stiffness: 200 });
          }
        }),
    [stepIndexSV, lastIndexSV, widthSV, translateX, slideTo],
  );

  const rowStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  if (loading || !recipe) {
    return <View style={[styles.root, { backgroundColor: tc.background }]} />;
  }

  const steps = recipe.steps;
  const currentStep = steps[stepIndex];
  const nextStep = steps[stepIndex + 1];
  const isFirstStep = stepIndex === 0;
  const isLastStep = stepIndex === steps.length - 1;

  const handleNext = async () => {
    void Haptics.impactAsync(ImpactFeedbackStyle.Medium);
    if (isLastStep) {
      // Honor the "Show rating prompt after cooking" preference. When OFF,
      // skip PostCook entirely — still mark the cook complete so Profile stats
      // and the "previously rated" check stay accurate.
      let showPrompt = true;
      try {
        const prefs = await getUserPreferences();
        showPrompt = prefs.showRatingPrompt;
      } catch (e) {
        console.error('[cookmode] failed to read prefs, defaulting to show prompt', e);
      }
      if (showPrompt) {
        // push, not replace: Cook Mode stays mounted under PostCook so its back
        // chevron / swipe-back returns here at the last step with timers, text
        // size, theme, and scale intact. Finishing PostCook resets to Home.
        navigation.push('PostCook', { recipeId: recipe.id, cookId, scale, theme });
      } else {
        try {
          await completeCook(cookId);
        } catch (e) {
          console.error('[cookmode] failed to complete cook', e);
        }
        // Reset to Home tab so a finished cook always lands at the app's
        // surface, regardless of which tab the user started from.
        navigation.reset({
          index: 0,
          routes: [
            {
              name: 'Tabs',
              state: {
                index: 0,
                routes: [{ name: 'Home' }],
              },
            },
          ],
        });
      }
    } else {
      // Same transition the gesture produces, so buttons and swipe read as one
      // system rather than two ways of changing the step.
      slideTo(1);
    }
  };

  const handlePrev = () => {
    if (isFirstStep) return;
    void Haptics.impactAsync(ImpactFeedbackStyle.Light);
    slideTo(-1);
  };

  // Mirror the step bounds for the gesture worklets. Assigned during render so
  // they track `steps` without an extra effect; both are plain numbers.
  lastIndexSV.value = steps.length - 1;

  // Cook Mode step-text scale (M/L/XL). Applies to the instruction text only —
  // ingredient chips and timer pills keep their own sizes.
  const textScale = COOK_TEXT_SCALE[textSize];
  const paneTheme = tc.pane;

  // Timer taps cycle idle -> running -> cancel, and dismiss once completed.
  const handleTimerPress = (timerId: string, label: string, durationSeconds: number) => {
    const status = timers[timerId]?.status ?? 'idle';
    if (status === 'idle') startTimer(timerId, label, durationSeconds);
    else if (status === 'running') cancelTimer(timerId);
    else dismissCompletedTimer(timerId);
  };

  return (
    <View style={[styles.root, { backgroundColor: tc.background }]}>
      <StatusBar style={tc.statusBarStyle} />

      {/* ── Header: top row, progress dots, recipe label ──────────────── */}
      <View style={[styles.header, { paddingTop: insets.top + TOP_BELOW_INSET }]}>
        <View style={styles.topRow}>
          <Pressable
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel="Exit cook mode"
            hitSlop={{ top: 0, bottom: 0, left: 12, right: 12 }}
            style={({ pressed }) => [styles.exit, pressed && styles.pressed]}
          >
            <Text role="body" color={tc.labelColor} style={styles.exitText} maxFontSizeMultiplier={1.3}>
              Exit
            </Text>
          </Pressable>
          <View style={styles.topRowSpacer} />
          <Text role="body" color={tc.labelColor} style={styles.counter} maxFontSizeMultiplier={1.3}>
            {`Step ${stepIndex + 1} of ${steps.length}`}
          </Text>
          <IconButton
            icon={SlidersHorizontal}
            tint={tc.labelColor}
            size="md"
            onPress={showSettings}
            accessibilityLabel="Cook settings"
          />
        </View>

        {/* Progress dots. Hidden from VoiceOver: the counter says the same. */}
        <View
          style={styles.dots}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {steps.map((_, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                i === stepIndex
                  ? { width: 24, backgroundColor: colors[tc.accentColor] }
                  : { width: 8, backgroundColor: i < stepIndex ? tc.dotDone : tc.dotUpcoming },
              ]}
            />
          ))}
        </View>

        <Text
          role="sectionLabel"
          color={tc.accentColor}
          style={styles.recipeLabel}
          numberOfLines={2}
          maxFontSizeMultiplier={1.4}
        >
          {recipe.title}
        </Text>
      </View>

      {/* ── Content ──────────────────────────────────────────────────── */}
      {/* A 3-pane row (previous / current / next) that slides horizontally.
          Each pane owns its vertical ScrollView so long step text still
          scrolls; the gesture's failOffsetY yields to that scroll. */}
      <View style={styles.contentWrap}>
        <GestureDetector gesture={swipeGesture}>
          <Animated.View style={[styles.paneRow, rowStyle]}>
            {[-1, 0, 1].map((offset) => {
              const paneIndex = stepIndex + offset;
              const paneStep = steps[paneIndex];
              // Edges have no neighbor to render — the gap is never visible
              // because the row can't travel past it (see EDGE_RESISTANCE).
              if (!paneStep) {
                return (
                  <View
                    key={`pane-empty-${offset}`}
                    style={[styles.pane, { width: screenWidth, left: offset * screenWidth }]}
                  />
                );
              }
              return (
                <View
                  key={`pane-${paneIndex}`}
                  style={[styles.pane, { width: screenWidth, left: offset * screenWidth }]}
                  // Only the centered pane is exposed to assistive tech, so a
                  // screen reader never reads the neighboring steps.
                  accessibilityElementsHidden={offset !== 0}
                  importantForAccessibility={offset === 0 ? 'auto' : 'no-hide-descendants'}
                  pointerEvents={offset === 0 ? 'auto' : 'none'}
                >
                  <CookStepPane
                    step={paneStep}
                    nextStep={steps[paneIndex + 1]}
                    theme={paneTheme}
                    textScale={textScale}
                    timers={timers}
                    onTimerPress={handleTimerPress}
                    system={system}
                    scale={scale}
                  />
                </View>
              );
            })}
          </Animated.View>
        </GestureDetector>
      </View>

      {/* ── Controls ─────────────────────────────────────────────────── */}
      <View style={[styles.controls, { paddingBottom: insets.bottom + 4 }]}>
        <Pressable
          onPress={handlePrev}
          disabled={isFirstStep}
          accessibilityRole="button"
          accessibilityLabel="Previous step"
          accessibilityState={{ disabled: isFirstStep }}
          style={({ pressed }) => [
            styles.prev,
            { borderColor: tc.prevBorder },
            isFirstStep && styles.disabled,
            pressed && styles.pressed,
          ]}
        >
          <ChevronLeft size={24} strokeWidth={1.5} color={tc.prevIcon} />
        </Pressable>
        <Pressable
          onPress={handleNext}
          accessibilityRole="button"
          accessibilityLabel={isLastStep ? 'Finish' : 'Next step'}
          style={({ pressed }) => [styles.next, pressed && styles.pressed]}
        >
          <Text role="body" color="cream" style={styles.nextText} maxFontSizeMultiplier={1.3}>
            {isLastStep ? 'Finish' : 'Next'}
          </Text>
          <ArrowRight size={20} strokeWidth={1.5} color={colors.cream} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  // ── Header ──────────────────────────────────────────────────────────
  header: {
    paddingHorizontal: SIDE,
  },
  topRow: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
  },
  exit: {
    height: 44,
    justifyContent: 'center',
  },
  exitText: {
    fontFamily: 'Inter_600SemiBold',
    fontWeight: '600',
    fontSize: 16,
    lineHeight: 20,
  },
  topRowSpacer: {
    flex: 1,
  },
  counter: {
    fontFamily: 'Inter_600SemiBold',
    fontWeight: '600',
    fontSize: 14,
    lineHeight: 18,
  },
  dots: {
    marginTop: 14,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  dot: {
    height: 8,
    borderRadius: 4,
  },
  recipeLabel: {
    marginTop: 36,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 12 * 0.16,
  },
  // ── Content ─────────────────────────────────────────────────────────
  contentWrap: {
    flex: 1,
    marginTop: 14,
  },
  // The sliding row fills contentWrap; panes are absolutely positioned within
  // it at -1/0/+1 screen widths so only the transform animates.
  paneRow: {
    flex: 1,
  },
  pane: {
    position: 'absolute',
    top: 0,
    bottom: 0,
  },
  // ── Controls ────────────────────────────────────────────────────────
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: SIDE,
  },
  prev: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  next: {
    flex: 1,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.terracotta,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  nextText: {
    fontFamily: 'Inter_600SemiBold',
    fontWeight: '600',
    fontSize: 17,
    lineHeight: 22,
  },
  disabled: {
    opacity: 0.35,
  },
  pressed: {
    opacity: 0.85,
  },
});
