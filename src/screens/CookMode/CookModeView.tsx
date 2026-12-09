import * as Haptics from 'expo-haptics';
import { ImpactFeedbackStyle } from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { ArrowRight, ChevronLeft, Moon, Sun } from 'lucide-react-native';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  interpolateColor,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../../components/Text';
import { CookStepPane } from './CookStepPane';
import { clearRecipeChecks } from '../../data/checks';
import { completeCook } from '../../data/cooks';
import { useRecipeDetail } from '../../data/hooks';
import { getUserPreferences, type MeasurementSystem } from '../../data/preferences';
import type { MainStackParamList } from '../../navigation/types';
import { colors, cookPalettes, type CookPalette } from '../../theme';
import { COOK_TEXT_SIZE_NAMES, cookStepType, type CookTextSize } from './textSize';
import { useTimerManager } from './useTimerManager';

/** Top padding below the safe-area inset, matching Home. */
const TOP_BELOW_INSET = 15;
const SIDE = 24;
/** Recipes with more steps than this show only the counter, no dots. */
const MAX_DOTS = 20;

// Swipe must be deliberate: commit on either enough horizontal travel OR a
// fast flick in the same direction. Distance is a fraction of screen width so
// the feel is consistent across device sizes; velocity catches quick flicks
// that never travel far.
const SWIPE_COMMIT_FRACTION = 0.3;
const SWIPE_COMMIT_VELOCITY = 500;

/** Slide duration on commit. Fast enough not to delay a cook mid-task. */
const SLIDE_DURATION_MS = 280;
/** The current dot stretching to the new step. Shorter than the slide, so it lands first. */
const DOT_DURATION_MS = 200;
/** Cream ↔ Ink crossfade and the sun/moon swap. */
const THEME_FADE_MS = 250;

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
  /** The Aa button: 24 → 28 → 32 → 24, saved by the caller. */
  onCycleTextSize: () => void;
};

/**
 * One progress dot. `position` is the current step as a continuous value, so
 * while it moves between two steps the old dot narrows from 24 to 8 as the new
 * one widens, and the accent color moves with it.
 */
function ProgressDot({
  index,
  position,
  palette,
}: {
  index: number;
  position: SharedValue<number>;
  palette: CookPalette;
}) {
  const accent = colors[palette.accent];
  const { dotDone, dotUpcoming } = palette;
  const style = useAnimatedStyle(() => {
    const t = Math.max(0, 1 - Math.abs(index - position.value));
    const base = index < position.value ? dotDone : dotUpcoming;
    return {
      width: 8 + 16 * t,
      backgroundColor: interpolateColor(t, [0, 1], [base, accent]),
    };
  });
  return <Animated.View style={[styles.dot, style]} />;
}

/**
 * Reduce Motion, kept current while Cook Mode is open. Reanimated's
 * useReducedMotion reads the setting once; a cook can be long enough for the
 * user to change it midway.
 */
function useLiveReduceMotion(): boolean {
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

export function CookModeView({
  recipeId,
  initialStepIndex = 0,
  scale = 1,
  theme,
  cookId,
  onToggleTheme,
  textSize,
  onCycleTextSize,
}: CookModeViewProps) {
  useKeepAwake();

  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();
  const insets = useSafeAreaInsets();
  const palette = cookPalettes[theme];
  // Every motion here falls back to an instant change with Reduce Motion.
  const reduceMotion = useLiveReduceMotion();

  const { data: recipe, loading } = useRecipeDetail(recipeId);
  const { timers, startTimer, cancelTimer, dismissCompletedTimer } = useTimerManager();

  const [stepIndex, setStepIndex] = useState(initialStepIndex);
  const { width: screenWidth, fontScale } = useWindowDimensions();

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
  // bounds they need are mirrored into shared values. stepIndexSV is the step
  // the panes are rendered around; pendingStepSV is the step the user is
  // heading to. They differ only while a slide is in flight, and every new
  // slide, swipe or tap works from pendingStepSV, so a tap that lands mid-slide
  // acts on where the user is going, never on the step being left.
  const stepIndexSV = useSharedValue(initialStepIndex);
  const pendingStepSV = useSharedValue(initialStepIndex);
  const lastIndexSV = useSharedValue(0);
  const widthSV = useSharedValue(screenWidth);

  // The dots' current step as a continuous value. Its target is pendingStepSV.
  const dotPosition = useSharedValue(initialStepIndex);

  useEffect(() => {
    widthSV.value = screenWidth;
  }, [screenWidth, widthSV]);

  /** Commit whatever step the user is heading to. */
  const commitStep = useCallback(() => {
    setStepIndex(pendingStepSV.value);
  }, [pendingStepSV]);

  /**
   * Reset the row offset *after* the step index changes, not inside the
   * animation callback. When the slide finishes, the row sits at ∓width with
   * the incoming pane visually centered; once stepIndex updates, that pane is
   * re-rendered at offset 0, so setting translateX back to 0 here is a no-op
   * visually. Resetting earlier would flash the outgoing step for one frame.
   * The dots have already landed (their move is shorter than the slide); this
   * only pins them to the committed step.
   *
   * If a tap moved the target again while this step was being committed,
   * catch up to it at once instead of settling on a step the user has left.
   */
  useLayoutEffect(() => {
    stepIndexSV.value = stepIndex;
    const pending = pendingStepSV.value;
    if (pending !== stepIndex) {
      cancelAnimation(translateX);
      setStepIndex(pending);
      return;
    }
    translateX.value = 0;
    cancelAnimation(dotPosition);
    dotPosition.value = stepIndex;
  }, [stepIndex, stepIndexSV, pendingStepSV, translateX, dotPosition]);

  /**
   * Move one step in `direction` from where the user is heading, then commit.
   * Shared by the gesture and the Previous/Next buttons so both produce the
   * identical transition. The dots start moving at the same moment, so they
   * keep in step with the swipe.
   *
   * The row only holds the rendered step and its two neighbors. A target one
   * pane away (or back on the rendered step, when a slide is reversed) slides
   * there from wherever the row is; a target two panes away, from a second tap
   * before the first slide was committed, can't be slid to, so it is committed
   * at once.
   */
  const slideTo = useCallback(
    (direction: 1 | -1) => {
      'worklet';
      const from = pendingStepSV.value;
      const target = Math.min(Math.max(from + direction, 0), lastIndexSV.value);
      if (target === from) return;
      pendingStepSV.value = target;
      dotPosition.value = reduceMotion
        ? target
        : withTiming(target, { duration: DOT_DURATION_MS, easing: Easing.out(Easing.cubic) });
      const offset = target - stepIndexSV.value;
      if (offset >= -1 && offset <= 1) {
        translateX.value = withTiming(
          -offset * widthSV.value,
          { duration: SLIDE_DURATION_MS, easing: Easing.out(Easing.cubic) },
          (finished) => {
            if (finished && offset !== 0) runOnJS(commitStep)();
          },
        );
      } else {
        cancelAnimation(translateX);
        translateX.value = -Math.sign(offset) * widthSV.value;
        runOnJS(commitStep)();
      }
    },
    [translateX, widthSV, commitStep, stepIndexSV, pendingStepSV, lastIndexSV, dotPosition, reduceMotion],
  );

  const swipeGesture = useMemo(
    () =>
      Gesture.Pan()
        // Only claim the gesture after a deliberate horizontal move; fail on
        // vertical movement so the ScrollView keeps long step text scrollable.
        // Activation needs 16px of horizontal travel, so a stationary tap on a
        // timer token is never captured — the token's Pressable still fires.
        .activeOffsetX([-16, 16])
        .failOffsetY([-12, 12])
        .onUpdate((e) => {
          // Edges are judged from the step the user is heading to, the same
          // one slideTo clamps on, so the two always agree.
          const atFirst = pendingStepSV.value === 0;
          const atLast = pendingStepSV.value === lastIndexSV.value;
          const dx = e.translationX;
          // Damp drags that would move past either end — there is no pane to
          // reveal, so the row rubber-bands instead of tracking the finger.
          const pastEdge = (dx > 0 && atFirst) || (dx < 0 && atLast);
          translateX.value = pastEdge ? dx * EDGE_RESISTANCE : dx;
        })
        .onEnd((e) => {
          // Edges are judged from the step the user is heading to, the same
          // one slideTo clamps on, so the two always agree.
          const atFirst = pendingStepSV.value === 0;
          const atLast = pendingStepSV.value === lastIndexSV.value;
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
            // Not committed (or blocked at an edge): settle on the step the
            // user is heading to. That is the rendered step unless the drag
            // interrupted a slide, in which case the row settles on the
            // incoming pane and commits it, so the content, counter and dots
            // always agree.
            const pending = pendingStepSV.value;
            // The row holds one neighbor each side, so never travel further.
            const offset = Math.max(-1, Math.min(1, pending - stepIndexSV.value));
            dotPosition.value = reduceMotion
              ? pending
              : withTiming(pending, { duration: DOT_DURATION_MS, easing: Easing.out(Easing.cubic) });
            translateX.value = withSpring(
              -offset * widthSV.value,
              { damping: 20, stiffness: 200 },
              (finished) => {
                if (finished && offset !== 0) runOnJS(commitStep)();
              },
            );
          }
        }),
    [stepIndexSV, pendingStepSV, lastIndexSV, widthSV, translateX, dotPosition, reduceMotion, slideTo, commitStep],
  );

  const rowStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  // ── Theme change: Cream ↔ Ink crossfade and the sun/moon swap ─────────
  // A cover in the old background color fades out over the new theme, and
  // the toggle's new icon turns in. pointerEvents none: nothing is blocked.
  const previousTheme = useRef(theme);
  const [fadeFrom, setFadeFrom] = useState<string | null>(null);
  const fadeOpacity = useSharedValue(0);
  const iconIn = useSharedValue(1);
  useLayoutEffect(() => {
    if (previousTheme.current === theme) return;
    const from = cookPalettes[previousTheme.current].background;
    previousTheme.current = theme;
    if (reduceMotion) return;
    setFadeFrom(from);
    fadeOpacity.value = 1;
    fadeOpacity.value = withTiming(0, { duration: THEME_FADE_MS, easing: Easing.out(Easing.quad) });
    iconIn.value = 0;
    iconIn.value = withTiming(1, { duration: THEME_FADE_MS, easing: Easing.out(Easing.quad) });
  }, [theme, reduceMotion, fadeOpacity, iconIn]);

  const fadeStyle = useAnimatedStyle(() => ({ opacity: fadeOpacity.value }));
  const iconStyle = useAnimatedStyle(() => ({
    opacity: iconIn.value,
    transform: [{ rotate: `${(1 - iconIn.value) * -45}deg` }],
  }));

  /**
   * What the Next button read when the finger went down: true if it read
   * "Finish". A tap that lands mid-slide completes the slide at touch-down
   * (see completeMotion), and on the second-to-last step that turns the button
   * into Finish before the finger lifts. Finishing stays a deliberate tap on a
   * button that already read Finish, so that press only lands on the last step.
   * Set in onPressIn, which fires at touch-down before any re-render, and
   * cleared when the press is handled.
   */
  const nextPressStartedOnLast = useRef<boolean | null>(null);

  /**
   * Any touch finishes the motion in progress, so an animation never stands
   * between the user and the screen: a slide in flight lands on its step and
   * is committed, the crossfade and icon swap jump to their end, and the dots
   * to their target. The tap's own action (Next, Previous, a drag) then works
   * from there. The finished-timer ring is a loop, stopped by tapping the
   * timer.
   */
  const completeMotion = useCallback(() => {
    cancelAnimation(fadeOpacity);
    fadeOpacity.value = 0;
    cancelAnimation(iconIn);
    iconIn.value = 1;
    const pending = pendingStepSV.value;
    // Clamped to the one rendered neighbor each side; a target two away is
    // already being committed and the layout effect recenters the row.
    const offset = Math.max(-1, Math.min(1, pending - stepIndexSV.value));
    cancelAnimation(translateX);
    translateX.value = -offset * widthSV.value;
    if (offset !== 0) commitStep();
    cancelAnimation(dotPosition);
    dotPosition.value = pending;
  }, [fadeOpacity, iconIn, pendingStepSV, stepIndexSV, translateX, widthSV, commitStep, dotPosition]);

  if (loading || !recipe) {
    return <View style={[styles.root, { backgroundColor: palette.background }]} />;
  }

  const steps = recipe.steps;
  const isFirstStep = stepIndex === 0;
  const isLastStep = stepIndex === steps.length - 1;
  const showDots = steps.length <= MAX_DOTS;

  const handleNext = async () => {
    const startedOnLast = nextPressStartedOnLast.current ?? isLastStep;
    nextPressStartedOnLast.current = null;
    // This touch completed the slide onto the last step; it doesn't finish.
    if (isLastStep && !startedOnLast) return;
    void Haptics.impactAsync(ImpactFeedbackStyle.Medium);
    if (isLastStep) {
      // The cook is finished: clear this recipe's saved ingredient and prep
      // checks, on both paths below. Exit (goBack) keeps them.
      void clearRecipeChecks(recipe.id);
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
        // Post-Cook has no way back into Cook Mode (the cook is finished) and
        // "Done" resets to Home. It is Cream whichever theme the cook used.
        navigation.push('PostCook', { recipeId: recipe.id, cookId, scale, theme: 'light' });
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

  // Step text, chips and timer tokens all use this: the Aa size, scaled up
  // (never down) by Dynamic Type.
  const stepType = cookStepType(textSize, fontScale);

  // Timer taps cycle idle -> running -> cancel, and dismiss once completed.
  const handleTimerPress = (timerId: string, label: string, durationSeconds: number) => {
    const status = timers[timerId]?.status ?? 'idle';
    if (status === 'idle') startTimer(timerId, label, durationSeconds);
    else if (status === 'running') cancelTimer(timerId);
    else dismissCompletedTimer(timerId);
  };

  return (
    <View style={[styles.root, { backgroundColor: palette.background }]} onTouchStart={completeMotion}>
      <StatusBar style={palette.statusBar} />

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
            <Text role="cookTopLabel" color={palette.label} maxFontSizeMultiplier={1.3}>
              Exit
            </Text>
          </Pressable>
          <View style={styles.topRowSpacer} />
          <View style={styles.rightGroup}>
            <Text role="cookCounter" color={palette.label} maxFontSizeMultiplier={1.3}>
              {`Step ${stepIndex + 1} of ${steps.length}`}
            </Text>
            <Pressable
              onPress={onCycleTextSize}
              accessibilityRole="button"
              accessibilityLabel={`Text size, ${COOK_TEXT_SIZE_NAMES[textSize]}. Double tap to change.`}
              hitSlop={2}
              style={({ pressed }) => [
                styles.circleButton,
                { backgroundColor: palette.control.background },
                pressed && styles.pressed,
              ]}
            >
              <Text role="cookTextSizeButton" color={palette.control.text} maxFontSizeMultiplier={1.2}>
                Aa
              </Text>
            </Pressable>
            <Pressable
              onPress={() => onToggleTheme?.()}
              accessibilityRole="button"
              accessibilityLabel={theme === 'dark' ? 'Switch to light' : 'Switch to dark'}
              hitSlop={2}
              style={({ pressed }) => [
                styles.circleButton,
                { backgroundColor: palette.control.background },
                pressed && styles.pressed,
              ]}
            >
              <Animated.View style={iconStyle}>
                {theme === 'dark' ? (
                  <Sun size={18} strokeWidth={1.5} color={palette.control.icon} />
                ) : (
                  <Moon size={18} strokeWidth={1.5} color={palette.control.icon} />
                )}
              </Animated.View>
            </Pressable>
          </View>
        </View>

        {/* Progress dots. Hidden from VoiceOver (the counter says the same),
            and not drawn past 20 steps; the space stays so nothing shifts. */}
        <View
          style={styles.dots}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {showDots
            ? steps.map((_, i) => (
                <ProgressDot key={i} index={i} position={dotPosition} palette={palette} />
              ))
            : null}
        </View>

        <Text
          role="cookRecipeLabel"
          color={palette.accent}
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
                    palette={palette}
                    stepType={stepType}
                    // Neighbor panes are off screen: their finished-timer rings
                    // don't pulse until the pane is the current step.
                    reduceMotion={reduceMotion || offset !== 0}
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
      {/* At least 16 from the bottom, so home-button phones aren't flush. */}
      <View style={[styles.controls, { paddingBottom: Math.max(insets.bottom + 4, 16) }]}>
        <Pressable
          onPress={handlePrev}
          disabled={isFirstStep}
          accessibilityRole="button"
          accessibilityLabel="Previous step"
          accessibilityState={{ disabled: isFirstStep }}
          style={({ pressed }) => [
            styles.prev,
            { borderColor: palette.previous.border },
            isFirstStep && styles.disabled,
            pressed && styles.pressed,
          ]}
        >
          <ChevronLeft size={24} strokeWidth={1.5} color={palette.previous.icon} />
        </Pressable>
        <Pressable
          onPressIn={() => {
            nextPressStartedOnLast.current = isLastStep;
          }}
          onPress={handleNext}
          accessibilityRole="button"
          accessibilityLabel={isLastStep ? 'Finish' : 'Next step'}
          style={({ pressed }) => [
            styles.next,
            { backgroundColor: palette.next.background },
            pressed && styles.pressed,
          ]}
        >
          <Text role="cookButton" color={palette.next.text} maxFontSizeMultiplier={1.3}>
            {isLastStep ? 'Finish' : 'Next'}
          </Text>
          <ArrowRight size={20} strokeWidth={1.5} color={palette.next.icon} />
        </Pressable>
      </View>

      {/* Theme crossfade cover (see above). Last, so it sits over everything. */}
      {fadeFrom ? (
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: fadeFrom }, fadeStyle]}
        />
      ) : null}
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
  topRowSpacer: {
    flex: 1,
  },
  // Counter, Aa, theme toggle; the toggle's right edge is on the 24 margin.
  rightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  circleButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dots: {
    marginTop: 14,
    height: 8,
    flexDirection: 'row',
    gap: 6,
  },
  dot: {
    height: 8,
    borderRadius: 4,
  },
  recipeLabel: {
    marginTop: 36,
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  disabled: {
    opacity: 0.35,
  },
  pressed: {
    opacity: 0.85,
  },
});
