import * as Haptics from 'expo-haptics';
import { ImpactFeedbackStyle } from 'expo-haptics';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BackButton } from '../../components/BackButton';
import { BottomActionBar, BOTTOM_ACTION_BAR_HEIGHT } from '../../components/BottomActionBar';
import { Checkbox, CheckText } from '../../components/Checkbox';
import { Text } from '../../components/Text';
import { useRecipeDetail } from '../../data/hooks';
import { getUserPreferences, type MeasurementSystem } from '../../data/preferences';
import { useLiveReduceMotion } from '../../hooks/useLiveReduceMotion';
import { useSavedChecks } from '../../hooks/useSavedChecks';
import { countChecked, prepTaskParts, prepWaitMinutes, type CheckMap } from '../../lib/cookFlow';
import { describePrepItem } from '../../lib/prepLabel';
import { convertAmount, convertTemperatures, scaleAmount } from '../../lib/units';
import type { MainStackParamList } from '../../navigation/types';
import { colors, withAlpha } from '../../theme';
import { buildPrepTasks } from './prepTasks';

const SIDE = 20;
const TOP_BELOW_INSET = 15;
const PROGRESS_MS = 250;
const STATUS_FADE_MS = 250;

type Nav = NativeStackNavigationProp<MainStackParamList>;
type Route = RouteProp<MainStackParamList, 'PrepMode'>;

export function PrepModeScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<Route>();
  const insets = useSafeAreaInsets();
  const reduceMotion = useLiveReduceMotion();

  const { data: recipe, loading } = useRecipeDetail(route.params.recipeId);

  // Session-only serving multiplier handed down from Recipe Detail; absent
  // means 1x. Passed straight on to Cook Mode so the whole flow agrees.
  const scale = route.params.scale ?? 1;

  // Prep labels are free text. Temperatures are converted, and a scaled recipe
  // also rewrites a *leading* quantity ("2 cups flour, sifted"). Quantities
  // mid-sentence ("Measure out 2 cups flour") are left alone — a rewrite there
  // is far more likely to mangle the label than to help.
  // Recipe Detail's choice for this session when it passed one, else the
  // Default units from Profile.
  const routeUnits = route.params.units;
  const [system, setSystem] = useState<MeasurementSystem>(routeUnits ?? 'imperial');
  useEffect(() => {
    if (routeUnits) return;
    let cancelled = false;
    getUserPreferences()
      .then((prefs) => {
        if (!cancelled) setSystem(prefs.measurementSystem);
      })
      .catch((e) => console.error('[prepmode] failed to read measurement pref', e));
    return () => {
      cancelled = true;
    };
  }, [routeUnits]);

  const tasks = useMemo(() => (recipe ? buildPrepTasks(recipe) : []), [recipe]);
  // Tasks the importer pre-checked, used only until the user's own checks exist.
  const defaults = useMemo<CheckMap>(
    () => Object.fromEntries(tasks.filter((t) => t.defaultChecked).map((t) => [t.id, true as const])),
    [tasks],
  );
  // Prep checks, saved per recipe; cleared when a cook is finished.
  const { checks, toggle, loaded } = useSavedChecks('prep', recipe?.id, defaults);

  const total = tasks.length;
  const done = countChecked(
    checks,
    tasks.map((t) => t.id),
  );
  const allDone = total > 0 && done === total;

  // Motion #2: the progress fill slides to its new width over 250ms. The
  // first value after load is set, not animated.
  const progress = useSharedValue(0);
  const progressReady = useRef(false);
  useEffect(() => {
    if (!loaded) return;
    const target = total > 0 ? done / total : 0;
    cancelAnimation(progress);
    if (!progressReady.current || reduceMotion) {
      progressReady.current = true;
      progress.value = target;
      return;
    }
    progress.value = withTiming(target, { duration: PROGRESS_MS, easing: Easing.out(Easing.cubic) });
  }, [loaded, done, total, reduceMotion, progress]);
  const fillStyle = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  // The status line crossfades to "All set. Time to cook." when every task
  // is done.
  // Like the bar, the first value after load is set, not animated, so a
  // finished prep opens on "All set" without a crossfade.
  const allSet = useSharedValue(0);
  const statusReady = useRef(false);
  useEffect(() => {
    if (!loaded) return;
    cancelAnimation(allSet);
    if (!statusReady.current || reduceMotion) {
      statusReady.current = true;
      allSet.value = allDone ? 1 : 0;
      return;
    }
    allSet.value = withTiming(allDone ? 1 : 0, { duration: STATUS_FADE_MS, easing: Easing.out(Easing.quad) });
  }, [loaded, allDone, reduceMotion, allSet]);
  const workingStyle = useAnimatedStyle(() => ({ opacity: 1 - allSet.value }));
  const allSetStyle = useAnimatedStyle(() => ({ opacity: allSet.value }));

  useEffect(() => {
    if (!loading && !recipe) {
      navigation.goBack();
    }
  }, [loading, recipe, navigation]);

  if (loading || !recipe) {
    return <View style={styles.root} />;
  }

  // A tap anywhere finishes the bar and status fades at once, so motion never
  // stands between the user and the next check.
  const completeMotion = () => {
    cancelAnimation(progress);
    progress.value = total > 0 ? done / total : 0;
    cancelAnimation(allSet);
    allSet.value = allDone ? 1 : 0;
  };

  const handleToggle = (id: string) => {
    void Haptics.impactAsync(ImpactFeedbackStyle.Light);
    toggle(id);
  };

  const workingText = `Do these before the heat goes on. ${done} of ${total} done.`;
  const allSetText = 'All set. Time to cook.';

  return (
    <View style={styles.root} onTouchStart={completeMotion}>
      <StatusBar style="dark" />

      <View style={[styles.topRow, { paddingTop: insets.top + TOP_BELOW_INSET }]}>
        <BackButton onPress={() => navigation.goBack()} />
      </View>

      <ScrollView
        style={styles.scroll}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: SIDE, paddingBottom: BOTTOM_ACTION_BAR_HEIGHT + 24 }}
      >
        <Text role="flowLabel" style={styles.label}>
          {recipe.title}
        </Text>
        <Text role="prepHeadline" style={styles.headline} accessibilityRole="header">
          Prep first.
        </Text>

        {/* Status line: the working text sets the height; "All set" fades in
            over it. Only the visible one is read by VoiceOver. */}
        <View style={styles.status} accessibilityLiveRegion="polite">
          {total > 0 ? (
            <>
              <Animated.View
                style={workingStyle}
                accessibilityElementsHidden={allDone}
                importantForAccessibility={allDone ? 'no-hide-descendants' : 'auto'}
              >
                <Text role="statusLine">{workingText}</Text>
              </Animated.View>
              <Animated.View
                style={[StyleSheet.absoluteFill, allSetStyle]}
                pointerEvents="none"
                accessibilityElementsHidden={!allDone}
                importantForAccessibility={allDone ? 'auto' : 'no-hide-descendants'}
              >
                <Text role="statusLine">{allSetText}</Text>
              </Animated.View>
            </>
          ) : (
            <Text role="statusLine">{allSetText}</Text>
          )}
        </View>

        {total > 0 && (
          <>
            <View
              style={styles.track}
              accessibilityRole="progressbar"
              accessibilityLabel="Prep progress"
              accessibilityValue={{ min: 0, max: total, now: done, text: `${done} of ${total} done` }}
            >
              <Animated.View style={[styles.fill, fillStyle]} />
            </View>

            <View style={styles.list}>
              {tasks.map((task) => {
                // Clean the label ("Chop strips bacon" → "Chop bacon") and pull
                // the amount from the ingredient it acts on, scaled and
                // converted like the rest of the flow.
                const display = describePrepItem(task.label, recipe.ingredients);
                const label = convertTemperatures(scaleAmount(display.label, scale), system);
                const amount = display.amount ? convertAmount(scaleAmount(display.amount, scale), system) : null;
                const parts = prepTaskParts(label, amount);
                const minutes = prepWaitMinutes(task.duration);
                // A wait that isn't in minutes ("overnight") shows as written.
                // A stored zero ("0 min") means no wait: no badge.
                const raw = task.duration?.trim() || null;
                const badge = minutes ? `${minutes} min` : raw && !/^0+\s*(m|min|mins|minutes?)?$/i.test(raw) ? raw : null;
                const checked = !!checks[task.id];
                const spoken = parts.map((p) => p.text).join('');
                return (
                  <Pressable
                    // Remounted once the saved checks load, so they appear
                    // checked at once instead of animating in.
                    key={`${task.id}:${loaded ? 1 : 0}`}
                    onPress={() => handleToggle(task.id)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked }}
                    accessibilityLabel={
                      minutes ? `${spoken}, ${minutes} minutes` : badge ? `${spoken}, ${badge}` : spoken
                    }
                    style={styles.row}
                  >
                    <Checkbox checked={checked} size={28} reduceMotion={reduceMotion} />
                    <CheckText checked={checked} reduceMotion={reduceMotion} role="prepTask">
                      {parts.map((part, i) =>
                        part.amount ? (
                          <Text key={i} role="prepTaskAmount" color={checked ? 'mute' : 'ink'}>
                            {part.text}
                          </Text>
                        ) : (
                          part.text
                        ),
                      )}
                    </CheckText>
                    {badge ? (
                      <View style={styles.badge}>
                        {/* Capped so the badge leaves the task text room at
                            the largest Dynamic Type. */}
                        <Text role="badge" maxFontSizeMultiplier={1.5}>
                          {badge}
                        </Text>
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </>
        )}
      </ScrollView>

      <BottomActionBar
        label="Start cooking"
        onPress={() => navigation.push('CookMode', { recipeId: recipe.id, scale, units: system })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.cream,
  },
  topRow: {
    paddingHorizontal: SIDE,
    flexDirection: 'row',
  },
  scroll: {
    flex: 1,
  },
  label: {
    marginTop: 26,
  },
  headline: {
    marginTop: 10,
  },
  status: {
    marginTop: 10,
  },
  track: {
    marginTop: 14,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.oat,
    overflow: 'hidden',
  },
  fill: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.ink,
  },
  list: {
    marginTop: 22,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 72,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: withAlpha(colors.ink, 0.14),
  },
  badge: {
    flexShrink: 0,
    maxWidth: '40%',
    minHeight: 28,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: colors.oat,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
