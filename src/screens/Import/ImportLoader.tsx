import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  type SharedValue,
  useAnimatedProps,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { colors } from '../../theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Icons are drawn at 56 in Lucide's 24 box, stroke 1.25 (box units). */
const ICON_SIZE = 56;
const STROKE = 1.25;
/** One loop: four icons, 2s each. */
const LOOP_MS = 8000;
/** Within the loop: draw in by 14%, hold to 22%, fade out by 25%. */
const DRAW_END = 0.14;
const HOLD_END = 0.22;
const FADE_END = 0.25;
/** The soup's steam bobs up 1.5 (box units) and back every 1.2s. */
const STEAM_RISE = (1.5 * ICON_SIZE) / 24;
const STEAM_PERIOD_MS = 1200;
/** Motion #8: the success check draws over 400ms. */
export const CHECK_DRAW_MS = 400;

type IconPath = { d: string; length: number };

// Lucide line icons (24 box), with each path's measured length so
// stroke-dashoffset can draw it from 1 to 0 of its length.
const CARROT: IconPath[] = [
  {
    d: 'M2.27 21.7s9.87-3.5 12.73-6.36a4.5 4.5 0 0 0-6.36-6.37C5.77 11.84 2.27 21.7 2.27 21.7zM8.64 14l-2.05-2.04M15.34 15l-2.46-2.46',
    length: 49.12,
  },
  { d: 'M22 9s-1.33-2-3.5-2C16.86 7 15 9 15 9s1.33 2 3.5 2S22 9 22 9z', length: 16.67 },
  { d: 'M15 2s-2 1.33-2 3.5S15 9 15 9s2-1.84 2-3.5C17 3.33 15 2 15 2z', length: 16.67 },
];
const COOKING_POT: IconPath[] = [
  { d: 'M2 12h20', length: 20 },
  { d: 'M20 12v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8', length: 34.28 },
  { d: 'm4 8 16-4', length: 16.49 },
  { d: 'm8.86 6.78-.45-1.81a2 2 0 0 1 1.45-2.43l1.94-.48a2 2 0 0 1 2.43 1.46l.45 1.8', length: 12.01 },
];
const SOUP_BOWL: IconPath[] = [
  { d: 'M12 21a9 9 0 0 0 9-9H3a9 9 0 0 0 9 9Z', length: 46.28 },
  { d: 'M7 21h10', length: 10 },
  { d: 'M19.5 12 22 6', length: 6.5 },
];
const SOUP_STEAM: IconPath[] = [
  { d: 'M16.25 3c.27.1.8.53.75 1.36-.06.83-.93 1.2-1 2.02-.05.78.34 1.24.73 1.62', length: 5.79 },
  { d: 'M11.25 3c.27.1.8.53.74 1.36-.05.83-.93 1.2-.98 2.02-.06.78.33 1.24.72 1.62', length: 5.78 },
  { d: 'M6.25 3c.27.1.8.53.75 1.36-.06.83-.93 1.2-1 2.02-.05.78.34 1.24.74 1.62', length: 5.8 },
];
const CHEF_HAT: IconPath[] = [
  {
    d: 'M17 21a1 1 0 0 0 1-1v-5.35c0-.457.316-.844.727-1.041a4 4 0 0 0-2.134-7.589 5 5 0 0 0-9.186 0 4 4 0 0 0-2.134 7.588c.411.198.727.585.727 1.041V20a1 1 0 0 0 1 1Z',
    length: 60.56,
  },
  { d: 'M6 17h12', length: 12 },
];
const CHECK: IconPath = { d: 'M20 6 9 17l-5-5', length: 22.63 };

/** Where this icon's 2s slot starts in the loop: carrot, pot, soup, hat. */
type Slot = 0 | 1 | 2 | 3;

/** The loop position (0–1) as seen from this icon's slot. */
function slotTime(clock: number, slot: number): number {
  'worklet';
  const t = clock - slot * FADE_END;
  return t < 0 ? t + 1 : t;
}

/** A shared or derived value, 0–1: how much of the path is drawn. */
type Progress = Readonly<Pick<SharedValue<number>, 'value'>>;

/** Dashes run 5% past each measured length, so no seam gap is left at the end. */
const DASH_PAD = 1.05;

function DrawnPath({ path, progress }: { path: IconPath; progress: Progress }) {
  const dash = path.length * DASH_PAD;
  const props = useAnimatedProps(() => ({
    strokeDashoffset: dash * (1 - progress.value),
    // A zero-length dash still paints a round cap dot: hide the stroke until it starts.
    strokeOpacity: progress.value > 0.001 ? 1 : 0,
  }));
  return (
    <AnimatedPath
      d={path.d}
      stroke={colors.ink}
      strokeWidth={STROKE}
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
      strokeDasharray={[dash, dash]}
      animatedProps={props}
    />
  );
}

function StaticIcon({ paths }: { paths: IconPath[] }) {
  return (
    <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24">
      {paths.map((p) => (
        <Path
          key={p.d}
          d={p.d}
          stroke={colors.ink}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      ))}
    </Svg>
  );
}

/** One icon of the loop: draws in, holds, fades out, on its own 2s slot. */
function LoopIcon({
  paths,
  steam,
  slot,
  clock,
  bob,
}: {
  paths: IconPath[];
  steam?: IconPath[];
  slot: Slot;
  clock: SharedValue<number>;
  bob: SharedValue<number>;
}) {
  // Derived on the UI thread from the shared clock, so the four never drift.
  const progress = useDerivedValue(() =>
    interpolate(slotTime(clock.value, slot), [0, DRAW_END], [0, 1], Extrapolation.CLAMP),
  );
  const opacityStyle = useAnimatedStyle(() => {
    const t = slotTime(clock.value, slot);
    const opacity =
      t <= HOLD_END ? 1 : t >= FADE_END ? 0 : 1 - (t - HOLD_END) / (FADE_END - HOLD_END);
    return { opacity };
  });
  const steamStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -bob.value * STEAM_RISE }] }));

  return (
    <Animated.View style={[styles.layer, opacityStyle]}>
      <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24">
        {paths.map((p) => (
          <DrawnPath key={p.d} path={p} progress={progress} />
        ))}
      </Svg>
      {steam && (
        <Animated.View style={[styles.layer, steamStyle]}>
          <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24">
            {steam.map((p) => (
              <DrawnPath key={p.d} path={p} progress={progress} />
            ))}
          </Svg>
        </Animated.View>
      )}
    </Animated.View>
  );
}

export interface ImportLoaderProps {
  /** 'loading' runs the cooking loop; 'success' swaps in the check. */
  state: 'loading' | 'success';
  reduceMotion: boolean;
}

/**
 * The Loading card's 96×96 tile contents. While loading, four Lucide line
 * icons (carrot, cooking-pot, soup, chef-hat) take 2s turns in an 8s loop:
 * each draws in over the first 14%, holds to 22% and fades out by 25% as the
 * next starts; the soup's steam bobs. On success a check draws over 400ms.
 * With Reduce Motion: the cooking-pot fully drawn, and the check instantly.
 */
export function ImportLoader({ state, reduceMotion }: ImportLoaderProps) {
  const clock = useSharedValue(0);
  const bob = useSharedValue(0);
  const check = useSharedValue(reduceMotion ? 1 : 0);
  const looping = state === 'loading' && !reduceMotion;

  useEffect(() => {
    if (!looping) return;
    clock.value = 0;
    clock.value = withRepeat(withTiming(1, { duration: LOOP_MS, easing: Easing.linear }), -1, false);
    bob.value = withRepeat(
      withSequence(
        withTiming(1, { duration: STEAM_PERIOD_MS / 2, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: STEAM_PERIOD_MS / 2, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      false,
    );
    return () => {
      cancelAnimation(clock);
      cancelAnimation(bob);
    };
  }, [looping, clock, bob]);

  useEffect(() => {
    if (state !== 'success') return;
    if (reduceMotion) {
      check.value = 1;
      return;
    }
    check.value = 0;
    check.value = withTiming(1, { duration: CHECK_DRAW_MS, easing: Easing.out(Easing.cubic) });
  }, [state, reduceMotion, check]);

  if (state === 'success') {
    return (
      <View style={styles.icon}>
        <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24">
          <DrawnPath path={CHECK} progress={check} />
        </Svg>
      </View>
    );
  }

  if (reduceMotion) {
    return (
      <View style={styles.icon}>
        <StaticIcon paths={COOKING_POT} />
      </View>
    );
  }

  return (
    <View style={styles.icon}>
      <LoopIcon paths={CARROT} slot={0} clock={clock} bob={bob} />
      <LoopIcon paths={COOKING_POT} slot={1} clock={clock} bob={bob} />
      <LoopIcon paths={SOUP_BOWL} steam={SOUP_STEAM} slot={2} clock={clock} bob={bob} />
      <LoopIcon paths={CHEF_HAT} slot={3} clock={clock} bob={bob} />
    </View>
  );
}

const styles = StyleSheet.create({
  icon: {
    width: ICON_SIZE,
    height: ICON_SIZE,
  },
  layer: {
    ...StyleSheet.absoluteFillObject,
  },
});
