import { useFocusEffect, useIsFocused, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { ArrowRight, Search } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type TextStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLiveReduceMotion } from '../../hooks/useLiveReduceMotion';
import { CAPSULE_NAV_CLEARANCE } from '../../components/CapsuleNav';
import { Text } from '../../components/Text';
import {
  useCurrentUserId,
  useHomeData,
  useUserPreferences,
  type HomeData,
  type HomeRecipe,
} from '../../data/hooks';
import { useGreetingTime } from '../../hooks/useGreetingTime';
import { formatHomeGreeting } from '../../lib/greeting';
import type { MainStackParamList } from '../../navigation/types';
import { colors } from '../../theme';

type Nav = NativeStackNavigationProp<MainStackParamList>;

// Home spec values (390-wide reference). Off the 4-based theme scale, so they
// live here rather than in spacing.
const SIDE = 20;
/** Content starts at y=62 on the reference phone, whose top inset is 47. */
const TOP_BELOW_INSET = 15;
const HEADER_HEIGHT = 40;
const GREETING_TOP = 40;
const DOORS_TOP = 18;
const ROW_MIN_HEIGHT = 138;
const RULE = 1.5;
const ARROW_SIZE = 52;
const NOTE_TOP = 20;

// Text role supplies Inter + Dynamic Type; these override size/weight. The
// family has to change with the weight — Inter ships one file per weight.
function font(size: number, weight: '400' | '600' | '700', extra: TextStyle = {}): TextStyle {
  const fontFamily =
    weight === '700' ? 'Inter_700Bold' : weight === '600' ? 'Inter_600SemiBold' : 'Inter_400Regular';
  return { fontFamily, fontWeight: weight, fontSize: size, ...extra };
}

type Door = {
  title: string;
  subline: string;
  /** Spoken label: the action, then the recipe (or what the door holds). */
  accessibilityLabel: string;
  primary: boolean;
  onPress: () => void;
};

type HomeState = 'standard' | 'uncooked' | 'firstRun';

function stateOf(data: HomeData): HomeState {
  if (data.recipeCount === 0) return 'firstRun';
  return data.lastCooked ? 'standard' : 'uncooked';
}

const GREETING_ENDING: Record<HomeState, string> = {
  standard: 'Where to?',
  uncooked: 'Ready to cook?',
  firstRun: 'Add your first recipe.',
};

const NOTE: Record<HomeState, string | null> = {
  standard: null,
  uncooked: 'Cook again shows up here after your first cook.',
  firstRun: 'Cook again and Try new show up here once you have recipes.',
};

function pluralRecipes(n: number): string {
  return `${n} ${n === 1 ? 'recipe' : 'recipes'}`;
}

function cookAgainSubline(recipe: HomeRecipe): string {
  const time = recipe.duration.trim();
  return time ? `${recipe.title} · ${time}` : recipe.title;
}

export function HomeScreen() {
  // Home waits for the user id so its queries never start on a placeholder
  // user and briefly report an empty library (the first-run doors).
  const { userId, resolved } = useCurrentUserId();
  if (!resolved) return <HomeFrame />;
  // No user id means nothing is stored yet, which is the first-run state.
  return userId ? <HomeWithData userId={userId} /> : <HomeView data={EMPTY_HOME} />;
}

const EMPTY_HOME: HomeData = { lastCooked: null, tryNew: null, recipeCount: 0, ready: true };

function HomeWithData({ userId }: { userId: string }) {
  const data = useHomeData(userId);
  return data.ready ? <HomeView data={data} /> : <HomeFrame />;
}

/** Cream page with no content: what shows for the moment before data loads. */
function HomeFrame() {
  return (
    <>
      <StatusBar style="dark" />
      <View style={styles.root} />
    </>
  );
}

function HomeView({ data }: { data: HomeData }) {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();

  // The name lives in preferences. Tabs stay mounted, so re-read it whenever
  // Home regains focus (the user may have just edited it on Profile).
  const { data: prefs, refresh: refreshPrefs } = useUserPreferences();
  useFocusEffect(
    useCallback(() => {
      refreshPrefs();
    }, [refreshPrefs]),
  );
  const displayName = prefs?.displayName ?? null;

  const state = stateOf(data);

  // Refreshed on focus and every minute while focused, not read on each render
  // (MESA-011: a stale "Morning" at lunchtime).
  const now = useGreetingTime(isFocused);
  const greeting = useMemo(
    () => formatHomeGreeting(now, displayName, GREETING_ENDING[state]),
    [now, displayName, state],
  );

  const openRecipes = (focusSearch: boolean) =>
    navigation.navigate('Tabs', {
      screen: 'Recipes',
      params: { focusSearch, request: Date.now() },
    });
  const openRecipe = (recipeId: string) => navigation.navigate('RecipeDetail', { recipeId });

  const browseAll: Door = {
    title: 'Browse all',
    subline: pluralRecipes(data.recipeCount),
    accessibilityLabel: `Browse all, ${pluralRecipes(data.recipeCount)}`,
    primary: false,
    onPress: () => openRecipes(false),
  };
  const tryNew = (recipe: HomeRecipe, primary: boolean): Door => ({
    title: 'Try new',
    subline: `${recipe.title} · never cooked`,
    accessibilityLabel: `Try new, ${recipe.title}`,
    primary,
    onPress: () => openRecipe(recipe.id),
  });

  let doors: Door[];
  if (state === 'firstRun') {
    doors = [
      {
        title: 'Paste a link',
        subline: 'Any recipe site, no clutter',
        accessibilityLabel: 'Paste a link, import a recipe from any recipe site',
        primary: true,
        onPress: () => navigation.navigate('Import', { mode: 'link' }),
      },
      {
        title: 'Snap a photo',
        subline: 'Cookbook page or recipe card',
        accessibilityLabel: 'Snap a photo, of a cookbook page or recipe card',
        primary: false,
        onPress: () => navigation.navigate('Import', { mode: 'photo' }),
      },
      {
        title: 'Type it in',
        subline: 'The one you know by heart',
        accessibilityLabel: 'Type it in, the recipe you know by heart',
        primary: false,
        onPress: () => navigation.navigate('Import', { mode: 'type' }),
      },
    ];
  } else if (state === 'uncooked') {
    // Nothing cooked means every recipe is uncooked, so tryNew is set.
    doors = [...(data.tryNew ? [tryNew(data.tryNew, true)] : []), browseAll];
  } else {
    const last = data.lastCooked!;
    doors = [
      {
        title: 'Cook again',
        subline: cookAgainSubline(last),
        accessibilityLabel: `Cook again, ${last.title}`,
        primary: true,
        onPress: () => openRecipe(last.id),
      },
      // Hidden once every recipe has been cooked.
      ...(data.tryNew ? [tryNew(data.tryNew, false)] : []),
      browseAll,
    ];
  }

  const note = NOTE[state];

  return (
    <>
      <StatusBar style="dark" />
      <ScrollView
        style={styles.root}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: insets.top + TOP_BELOW_INSET,
          paddingBottom: insets.bottom + CAPSULE_NAV_CLEARANCE,
          paddingHorizontal: SIDE,
        }}
      >
        {/* ── Header ─────────────────────────────────────────────────── */}
        <View style={styles.header}>
          <Text role="body" color="ink" style={styles.wordmark} maxFontSizeMultiplier={1.2}>
            mesa
          </Text>
          {state !== 'firstRun' && (
            <Pressable
              onPress={() => openRecipes(true)}
              accessibilityRole="button"
              accessibilityLabel="Search recipes"
              hitSlop={4}
              style={({ pressed }) => [styles.searchButton, pressed && styles.pressed]}
            >
              <Search size={18} color={colors.ink} strokeWidth={1.5} />
            </Pressable>
          )}
        </View>

        {/* ── Greeting ───────────────────────────────────────────────── */}
        {/* Hidden until preferences load, so a cold launch doesn't flash the
            nameless greeting and then add the name. */}
        <Text
          role="body"
          color="mute"
          style={prefs === null ? { ...styles.greeting, opacity: 0 } : styles.greeting}
        >
          {greeting}
        </Text>

        {/* ── Doors ──────────────────────────────────────────────────── */}
        <View style={styles.doors}>
          {doors.map((door, i) => (
            <DoorRow
              key={door.title}
              index={i}
              number={String(i + 1).padStart(2, '0')}
              door={door}
              // States 6 and 7 close the list with a bottom rule.
              closing={state !== 'standard' && i === doors.length - 1}
            />
          ))}
        </View>

        {note && (
          <Text role="caption" color="mute" style={styles.note}>
            {note}
          </Text>
        )}
      </ScrollView>
    </>
  );
}

// ─── Motion ───────────────────────────────────────────────────────────────────

/** Motion #3: door rows rise 8 and fade in, 40ms apart, once per launch. */
const DOOR_RISE = 8;
const DOOR_STAGGER_MS = 40;
const DOOR_ENTER_MS = 240;
/** Pressing a door nudges its arrow 4 to the right. */
const ARROW_NUDGE = 4;
const ARROW_NUDGE_MS = 120;

/**
 * Whether Home's doors have already made their entrance since launch. Module
 * state, so it survives Home remounting (a data reload, a reset to Tabs) and
 * resets only with the JS context.
 */
let doorsEntered = false;

function DoorRow({
  index,
  number,
  door,
  closing,
}: {
  index: number;
  number: string;
  door: Door;
  closing: boolean;
}) {
  const reduceMotion = useLiveReduceMotion();
  // Decided on first render: animate only the first time Home appears.
  const animateIn = useRef(!doorsEntered && !reduceMotion).current;
  const enter = useSharedValue(animateIn ? 0 : 1);
  const nudge = useSharedValue(0);

  useEffect(() => {
    doorsEntered = true;
    if (!animateIn) return;
    enter.value = withDelay(
      index * DOOR_STAGGER_MS,
      withTiming(1, { duration: DOOR_ENTER_MS, easing: Easing.out(Easing.cubic) }),
    );
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, on mount

  const enterStyle = useAnimatedStyle(() => ({
    opacity: enter.value,
    transform: [{ translateY: (1 - enter.value) * DOOR_RISE }],
  }));
  const arrowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: nudge.value }] }));

  const pressIn = () => {
    if (reduceMotion) return;
    nudge.value = withTiming(ARROW_NUDGE, { duration: ARROW_NUDGE_MS, easing: Easing.out(Easing.quad) });
  };
  const pressOut = () => {
    nudge.value = reduceMotion ? 0 : withTiming(0, { duration: ARROW_NUDGE_MS, easing: Easing.out(Easing.quad) });
  };

  return (
    <Animated.View style={enterStyle}>
      <Pressable
        onPress={door.onPress}
        onPressIn={pressIn}
        onPressOut={pressOut}
        accessibilityRole="button"
        accessibilityLabel={door.accessibilityLabel}
        style={({ pressed }) => [styles.row, closing && styles.rowClosing, pressed && styles.pressed]}
      >
        <View style={styles.rowText}>
          <Text role="sectionLabel" color="mute" style={styles.number}>
            {number}
          </Text>
          {/* Scaling is capped so the longest title ("Snap a photo") wraps to
              at most two lines of whole words; the row has no fixed height, so it
              grows rather than clipping. */}
          <Text role="display" color="ink" style={styles.title} maxFontSizeMultiplier={1.35}>
            {door.title}
          </Text>
          <Text role="body" color="mute" style={styles.subline} numberOfLines={1}>
            {door.subline}
          </Text>
        </View>
        <View style={[styles.arrow, door.primary ? styles.arrowPrimary : styles.arrowSecondary]}>
          <Animated.View style={arrowStyle}>
            <ArrowRight
              size={22}
              color={door.primary ? colors.cream : colors.ink}
              strokeWidth={1.8}
            />
          </Animated.View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.cream,
  },
  pressed: {
    opacity: 0.7,
  },
  header: {
    height: HEADER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  // -0.03em at 20px
  wordmark: font(20, '700', { letterSpacing: -0.6, lineHeight: 24 }),
  searchButton: {
    width: HEADER_HEIGHT,
    height: HEADER_HEIGHT,
    borderRadius: HEADER_HEIGHT / 2,
    backgroundColor: colors.oat,
    alignItems: 'center',
    justifyContent: 'center',
  },
  greeting: {
    marginTop: GREETING_TOP,
    ...font(15, '400', { lineHeight: 20 }),
  },
  doors: {
    marginTop: DOORS_TOP,
  },
  row: {
    minHeight: ROW_MIN_HEIGHT,
    borderTopWidth: RULE,
    borderTopColor: colors.ink,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  rowClosing: {
    borderBottomWidth: RULE,
    borderBottomColor: colors.ink,
  },
  rowText: {
    flex: 1,
    gap: 6,
  },
  // 12/600 caps, +0.16em
  number: {
    ...font(12, '600', { lineHeight: 16 }),
    letterSpacing: 1.92,
    textTransform: 'uppercase',
  },
  // 44/700, -0.045em, line-height 1
  title: font(44, '700', { letterSpacing: -1.98, lineHeight: 44 }),
  subline: font(15, '400', { lineHeight: 20 }),
  arrow: {
    width: ARROW_SIZE,
    height: ARROW_SIZE,
    borderRadius: ARROW_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowPrimary: {
    backgroundColor: colors.terracotta,
  },
  arrowSecondary: {
    borderWidth: RULE,
    borderColor: colors.ink,
  },
  // 13px, line-height 1.45
  note: {
    marginTop: NOTE_TOP,
    ...font(13, '400', { lineHeight: 19 }),
  },
});
