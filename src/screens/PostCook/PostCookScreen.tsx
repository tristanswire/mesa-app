import * as Haptics from 'expo-haptics';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { Star } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Line, Path } from 'react-native-svg';
import { AffiliateCard } from '../../components/AffiliateCard';
import { AffiliateDisclosure } from '../../components/AffiliateDisclosure';
import { BottomActionBar, BOTTOM_ACTION_BAR_HEIGHT } from '../../components/BottomActionBar';
import { Text } from '../../components/Text';
import {
  completeCook,
  getMostRecentCompletedCook,
  setCookNotes,
  setCookRating,
} from '../../data/cooks';
import { useRecipeDetail } from '../../data/hooks';
import { useLiveReduceMotion } from '../../hooks/useLiveReduceMotion';
import { AFFILIATES_ENABLED } from '../../lib/constants';
import type { MainStackParamList } from '../../navigation/types';
import { colors, typography } from '../../theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);

const TOP_BELOW_INSET = 15;
const SIDE = 20;
const TILE = 112;

// ── Celebration timeline (one 2.2s clock, 0 → 1) ──────────────────────
const CELEBRATION_MS = 2200;
const at = (ms: number) => ms / CELEBRATION_MS;
/** The chef-hat draws itself over the first ~1.1s. */
const HAT_END = at(1100);
/** The tile pops 1 → 1.06 → 1 from 0.85s to 1.7s. */
const POP = [at(850), at(1275), at(1700)];
/** The burst fades and scales in (0.95–1.3s), then out (1.3–2.2s). */
const BURST = [at(950), at(1300), 1];
const BURST_START_MS = 950;

// Lucide chef-hat (24 box): its outline and brim, with their measured
// lengths, so stroke-dashoffset can draw each from 1 to 0 of its length.
const HAT_PATHS = [
  {
    d: 'M17 21a1 1 0 0 0 1-1v-5.35c0-.457.316-.844.727-1.041a4 4 0 0 0-2.134-7.589 5 5 0 0 0-9.186 0 4 4 0 0 0-2.134 7.588c.411.198.727.585.727 1.041V20a1 1 0 0 0 1 1Z',
    length: 60.56,
  },
  { d: 'M6 17h12', length: 12 },
];

// The burst: 12 lines 30° apart, alternating long (radius 70–88) and short
// (72–82), drawn around the tile's center.
const BURST_BOX = 200;
const BURST_LINES = Array.from({ length: 12 }, (_, i) => {
  const angle = (i * 30 * Math.PI) / 180;
  const [inner, outer] = i % 2 === 0 ? [70, 88] : [72, 82];
  const c = BURST_BOX / 2;
  return {
    x1: c + inner * Math.sin(angle),
    y1: c - inner * Math.cos(angle),
    x2: c + outer * Math.sin(angle),
    y2: c - outer * Math.cos(angle),
  };
});

const STAR_POP_MS = 180;
const STAR_STAGGER_MS = 30;
const STAR_FILL_MS = 120;
/** Notes save this long after the last keystroke (and on Done). */
const NOTES_SAVE_DELAY_MS = 500;

type Nav = NativeStackNavigationProp<MainStackParamList>;
type Route = RouteProp<MainStackParamList, 'PostCook'>;

function HatPath({ d, length, draw }: { d: string; length: number; draw: SharedValue<number> }) {
  const props = useAnimatedProps(() => {
    const p = interpolate(draw.value, [0, HAT_END], [0, 1], Extrapolation.CLAMP);
    // Ease in-out, so the line starts and lands softly.
    const eased = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    return {
      strokeDashoffset: length * (1 - eased),
      strokeOpacity: eased > 0.001 ? 1 : 0,
    };
  });
  return (
    <AnimatedPath
      d={d}
      stroke={colors.ink}
      strokeWidth={1.25}
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
      strokeDasharray={[length, length]}
      animatedProps={props}
    />
  );
}

function RatingStar({
  value,
  filled,
  fillDelayMs,
  popToken,
  reduceMotion,
  animate,
  onPress,
}: {
  value: number;
  filled: boolean;
  fillDelayMs: number;
  /** Changes each time this star is tapped, to replay its pop. */
  popToken: number;
  reduceMotion: boolean;
  /** False until the user taps a star: a prefilled rating shows at once. */
  animate: boolean;
  onPress: () => void;
}) {
  const fill = useSharedValue(filled ? 1 : 0);
  const scale = useSharedValue(1);
  const wasFilled = useRef(filled);

  useEffect(() => {
    const already = wasFilled.current;
    wasFilled.current = filled;
    cancelAnimation(fill);
    // Unfilling is instant; a star that was already filling (a new tap
    // landed mid-ripple) completes at once; only newly filled stars ripple.
    if (!filled || reduceMotion || already || !animate) {
      fill.value = filled ? 1 : 0;
      return;
    }
    fill.value = withDelay(fillDelayMs, withTiming(1, { duration: STAR_FILL_MS }));
  }, [filled, fillDelayMs, reduceMotion, animate, fill]);

  useEffect(() => {
    if (popToken === 0 || reduceMotion) return;
    cancelAnimation(scale);
    scale.value = withSequence(
      withTiming(1.08, { duration: STAR_POP_MS / 2, easing: Easing.out(Easing.quad) }),
      withTiming(1, { duration: STAR_POP_MS / 2, easing: Easing.in(Easing.quad) }),
    );
  }, [popToken, reduceMotion, scale]);

  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const fillStyle = useAnimatedStyle(() => ({ opacity: fill.value }));

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Rate ${value} star${value === 1 ? '' : 's'}`}
      accessibilityState={{ selected: filled }}
      style={styles.starTarget}
    >
      <Animated.View style={popStyle}>
        <Star size={36} color={colors.mute} strokeWidth={1.5} />
        <Animated.View style={[StyleSheet.absoluteFill, fillStyle]} pointerEvents="none">
          <Star size={36} color={colors.terracotta} fill={colors.terracotta} strokeWidth={1.5} />
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

export function PostCookScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<Route>();
  const insets = useSafeAreaInsets();
  const reduceMotion = useLiveReduceMotion();
  const { recipeId, cookId } = route.params;

  const { data: recipe, loading } = useRecipeDetail(recipeId);

  const [rating, setRating] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  // The star that was tapped last and a counter to replay its pop; the star
  // the fill ripple starts from.
  const [pop, setPop] = useState<{ value: number; token: number }>({ value: 0, token: 0 });
  const [fillFrom, setFillFrom] = useState(1);
  // Only a user's tap animates the stars; a re-cook's prefilled rating fills
  // instantly.
  const [animateStars, setAnimateStars] = useState(false);
  // Nothing is written until the user rates or types, so an untouched
  // Post-Cook leaves this cook unrated, as before.
  const touched = useRef(false);
  const latest = useRef({ rating: null as number | null, notes: '' });

  // A re-cook starts from the last cook's rating and notes, which carry over
  // to this cook once the user changes anything.
  useEffect(() => {
    getMostRecentCompletedCook(recipeId)
      .then((prev) => {
        if (prev && prev.cookId !== cookId && !touched.current) {
          setRating(prev.rating);
          setNotes(prev.notes ?? '');
          latest.current = { rating: prev.rating, notes: prev.notes ?? '' };
        }
      })
      .catch((e) => console.error('[postcook] failed to load prior cook', e));
  }, [recipeId, cookId]);

  useEffect(() => {
    if (!loading && !recipe) {
      navigation.popToTop();
    }
  }, [loading, recipe, navigation]);

  // The cook is finished: block any back action (Android back, a stray
  // goBack) into Cook Mode. Swipe-back is off in the navigator; "Done" resets.
  useEffect(
    () =>
      navigation.addListener('beforeRemove', (e) => {
        const type = e.data.action.type;
        if (type === 'GO_BACK' || type === 'POP') e.preventDefault();
      }),
    [navigation],
  );

  // ── Saving as the user interacts ──────────────────────────────────────
  const notesTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveRating = useCallback(
    (value: number | null) => {
      setCookRating(cookId, value).catch((e) => console.error('[postcook] rating save failed', e));
    },
    [cookId],
  );
  const saveNotesNow = useCallback(() => {
    if (notesTimer.current) {
      clearTimeout(notesTimer.current);
      notesTimer.current = null;
    }
    if (!touched.current) return Promise.resolve();
    return setCookNotes(cookId, latest.current.notes).catch((e) =>
      console.error('[postcook] notes save failed', e),
    );
  }, [cookId]);

  // Leaving (Done resets the stack): write any pending notes, then mark the
  // cook complete.
  useEffect(
    () => () => {
      void saveNotesNow();
      completeCook(cookId).catch((e) => console.error('[postcook] failed to complete cook', e));
    },
    [cookId, saveNotesNow],
  );

  const handleStarPress = (value: number) => {
    void Haptics.selectionAsync();
    const next = rating === value ? null : value;
    // The first change also keeps any notes carried over from the last cook.
    if (!touched.current) {
      touched.current = true;
      void saveNotesNow();
    }
    latest.current.rating = next;
    setAnimateStars(true);
    setFillFrom((rating ?? 0) + 1);
    setRating(next);
    setPop((p) => ({ value, token: p.token + 1 }));
    saveRating(next);
  };

  const handleNotesChange = (text: string) => {
    if (!touched.current) {
      touched.current = true;
      // Keep a rating carried over from the last cook too.
      saveRating(latest.current.rating);
    }
    latest.current.notes = text;
    setNotes(text);
    if (notesTimer.current) clearTimeout(notesTimer.current);
    notesTimer.current = setTimeout(() => void saveNotesNow(), NOTES_SAVE_DELAY_MS);
  };

  // ── Celebration: plays once on open ───────────────────────────────────
  const clock = useSharedValue(0);
  const hapticFired = useRef(false);
  const hapticTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fireSuccess = useCallback(() => {
    if (hapticFired.current) return;
    hapticFired.current = true;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }, []);
  const started = useRef(false);
  const ready = !loading && !!recipe;
  useEffect(() => {
    if (!ready || started.current) return;
    started.current = true;
    if (reduceMotion) {
      clock.value = 1;
      fireSuccess();
      return;
    }
    clock.value = withTiming(1, { duration: CELEBRATION_MS, easing: Easing.linear });
    hapticTimer.current = setTimeout(fireSuccess, BURST_START_MS);
  }, [ready, reduceMotion, clock, fireSuccess]);
  useEffect(
    () => () => {
      if (hapticTimer.current) clearTimeout(hapticTimer.current);
    },
    [],
  );

  // A tap during the celebration completes it at once; nothing waits on it.
  const completeCelebration = () => {
    if (clock.value >= 1) return;
    cancelAnimation(clock);
    clock.value = 1;
    if (hapticTimer.current) clearTimeout(hapticTimer.current);
    fireSuccess();
  };

  const tileStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: interpolate(clock.value, POP, [1, 1.06, 1], Extrapolation.CLAMP) },
    ],
  }));
  const burstStyle = useAnimatedStyle(() => ({
    opacity: interpolate(clock.value, BURST, [0, 1, 0], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(clock.value, BURST, [0.82, 1, 1.14], Extrapolation.CLAMP) }],
  }));

  if (loading || !recipe) {
    return <View style={styles.root} />;
  }

  // Empty while affiliates are off, which hides the tools and the disclosure.
  const displayedTools = AFFILIATES_ENABLED ? recipe.tools.slice(0, 2) : [];

  // Done: back to Home at the tab root. Reset (not goBack) so the user can't
  // swipe back into Recipe Detail or Cook Mode: the cook has ended.
  const handleDone = () => {
    void saveNotesNow();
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
  };

  const notesType = typography.notes;

  return (
    <View style={styles.root} onTouchStart={completeCelebration}>
      <StatusBar style="dark" />

      <ScrollView
        style={styles.root}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={[
          styles.column,
          { paddingTop: insets.top + TOP_BELOW_INSET, paddingBottom: BOTTOM_ACTION_BAR_HEIGHT + 24 },
        ]}
      >
        {/* ── Celebration tile, with the burst around it ─────────────────── */}
        <View style={styles.tileWrap}>
          <Animated.View pointerEvents="none" style={[styles.burst, burstStyle]}>
            <Svg width={BURST_BOX} height={BURST_BOX}>
              {BURST_LINES.map((l, i) => (
                <Line
                  key={i}
                  {...l}
                  stroke={colors.terracotta}
                  strokeWidth={2.5}
                  strokeLinecap="round"
                />
              ))}
            </Svg>
          </Animated.View>
          {/* Decorative: hidden from VoiceOver. */}
          <Animated.View
            style={[styles.tile, tileStyle]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Svg width={60} height={60} viewBox="0 0 24 24">
              {HAT_PATHS.map((p) => (
                <HatPath key={p.d} d={p.d} length={p.length} draw={clock} />
              ))}
            </Svg>
          </Animated.View>
        </View>

        <Text role="flowLabel" align="center" style={styles.label}>
          COOKED TONIGHT
        </Text>
        {/* One line: capped just above its size, and shrinks to fit on a
            narrower (Display Zoom) screen rather than truncating. */}
        <Text
          role="postHeadline"
          align="center"
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1.1}
          accessibilityRole="header"
          style={styles.headline}
        >
          Nice work.
        </Text>
        <Text role="postRecipeName" align="center" style={styles.recipeName}>
          {recipe.title}
        </Text>

        <View style={styles.divider} />

        <Text role="statusLine" align="center" style={styles.prompt}>
          How did it turn out?
        </Text>
        <View style={styles.stars}>
          {[1, 2, 3, 4, 5].map((value) => {
            const filled = rating !== null && value <= rating;
            return (
              <RatingStar
                key={value}
                value={value}
                filled={filled}
                fillDelayMs={Math.max(0, value - fillFrom) * STAR_STAGGER_MS}
                popToken={pop.value === value ? pop.token : 0}
                reduceMotion={reduceMotion}
                animate={animateStars}
                onPress={() => handleStarPress(value)}
              />
            );
          })}
        </View>

        <TextInput
          value={notes}
          onChangeText={handleNotesChange}
          placeholder="Notes for next time"
          placeholderTextColor={colors.mute}
          multiline
          textAlignVertical="top"
          accessibilityLabel="Notes for next time"
          style={[
            styles.notes,
            {
              fontFamily: notesType.fontFamily,
              fontSize: notesType.fontSize,
              lineHeight: notesType.lineHeight,
              color: colors[notesType.color],
            },
          ]}
        />

        {/* ── Tools (affiliate; off while AFFILIATES_ENABLED is false) ───── */}
        {displayedTools.length > 0 && (
          <View style={styles.tools}>
            {displayedTools.map((tool) => (
              <AffiliateCard
                key={tool.id}
                productName={tool.name}
                partner={tool.partner}
                theme="light"
                toolId={tool.id}
                recipeId={recipe.id}
                affiliateUrl={tool.affiliateUrl}
                source="post_cook"
              />
            ))}
            <AffiliateDisclosure theme="light" />
          </View>
        )}
      </ScrollView>

      <BottomActionBar label="Done" onPress={handleDone} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.cream,
  },
  // One column, centered in the space above the action bar; it scrolls on
  // short phones instead of shrinking the type.
  column: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: SIDE,
  },
  tileWrap: {
    width: TILE,
    height: TILE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tile: {
    width: TILE,
    height: TILE,
    borderRadius: TILE / 2,
    backgroundColor: colors.oat,
    alignItems: 'center',
    justifyContent: 'center',
  },
  burst: {
    position: 'absolute',
    width: BURST_BOX,
    height: BURST_BOX,
    left: (TILE - BURST_BOX) / 2,
    top: (TILE - BURST_BOX) / 2,
  },
  label: {
    marginTop: 28,
  },
  headline: {
    marginTop: 10,
  },
  recipeName: {
    marginTop: 10,
  },
  divider: {
    marginTop: 32,
    width: 32,
    height: 1.5,
    backgroundColor: colors.ink,
  },
  prompt: {
    marginTop: 28,
  },
  stars: {
    flexDirection: 'row',
    gap: 2,
    marginTop: 6,
  },
  starTarget: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notes: {
    alignSelf: 'stretch',
    marginTop: 16,
    minHeight: 100,
    borderRadius: 16,
    backgroundColor: colors.oat,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 14,
    textAlign: 'left',
  },
  tools: {
    alignSelf: 'stretch',
    gap: 12,
    marginTop: 32,
  },
});
