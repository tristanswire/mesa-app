import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type NativeSyntheticEvent, type TextLayoutEventData } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  interpolateColor,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { colors, type TypographyRole } from '../../theme';
import { Text } from '../Text';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** The check, drawn in a 24 box. Its length (measured) drives the draw-in. */
const CHECK_PATH = 'M6.5 12.5 L10.5 16.5 L17.5 8.5';
const CHECK_LENGTH = 16.29;
const CHECK_MS = 150;
const STRIKE_MS = 200;
const BORDER = 1.5;

/**
 * Animate 0 → 1 (or back) when `on` changes. Instant with Reduce Motion. A
 * change that lands mid-animation first completes the one in flight, then
 * runs the new one, so a quick second tap is never lost or blocked.
 */
function useToggleProgress(on: boolean, durationMs: number, reduceMotion: boolean): SharedValue<number> {
  const progress = useSharedValue(on ? 1 : 0);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      progress.value = on ? 1 : 0;
      return;
    }
    cancelAnimation(progress);
    if (reduceMotion) {
      progress.value = on ? 1 : 0;
      return;
    }
    progress.value = on ? 0 : 1;
    progress.value = withTiming(on ? 1 : 0, { duration: durationMs, easing: Easing.out(Easing.quad) });
  }, [on, reduceMotion, durationMs, progress]);
  return progress;
}

export interface CheckboxProps {
  checked: boolean;
  size?: 24 | 28;
  /** The screen's Reduce Motion setting, read once per screen and passed down. */
  reduceMotion: boolean;
}

/**
 * A checkbox mark: unchecked is a 1.5 Ink border on white; checked is an Ink
 * fill with a Cream check that draws itself in over 150ms as the box fills.
 * Radius 7 at 24, 8 at 28.
 *
 * Purely visual: the row around it (the ingredient and prep rows in Recipe
 * Detail and Prep Mode) is the touch target and carries the checkbox role and
 * checked state, so VoiceOver reads the whole row once.
 *
 * The first value is shown without animation; remount it (a key) to show a
 * loaded value without playing the check.
 */
export function Checkbox({ checked, size = 24, reduceMotion }: CheckboxProps) {
  const progress = useToggleProgress(checked, CHECK_MS, reduceMotion);

  const boxStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.value, [0, 1], [colors.white, colors.ink]),
  }));
  const checkProps = useAnimatedProps(() => ({
    strokeDashoffset: CHECK_LENGTH * (1 - progress.value),
    // A round cap would leave a dot at the start of an undrawn check.
    strokeOpacity: progress.value > 0.001 ? 1 : 0,
  }));

  return (
    <Animated.View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[
        styles.box,
        { width: size, height: size, borderRadius: size === 28 ? 8 : 7 },
        boxStyle,
      ]}
    >
      <Svg width={size - BORDER * 2} height={size - BORDER * 2} viewBox="1.5 1.5 21 21">
        <AnimatedPath
          d={CHECK_PATH}
          stroke={colors.cream}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
          strokeDasharray={[CHECK_LENGTH, CHECK_LENGTH]}
          animatedProps={checkProps}
        />
      </Svg>
    </Animated.View>
  );
}

type Line = { x: number; y: number; width: number; height: number };

function StrikeLine({
  line,
  index,
  count,
  progress,
}: {
  line: Line;
  index: number;
  count: number;
  progress: SharedValue<number>;
}) {
  // The strike runs left to right across the lines in reading order.
  const style = useAnimatedStyle(() => {
    const part = Math.min(1, Math.max(0, progress.value * count - index));
    return { width: line.width * part };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.strike,
        // Through the middle of the x-height, not the line box.
        { left: line.x, top: line.y + line.height * 0.56 - 0.75 },
        style,
      ]}
    />
  );
}

export interface CheckTextProps {
  checked: boolean;
  reduceMotion: boolean;
  role: TypographyRole;
  children: React.ReactNode;
}

/**
 * A checklist row's text: Ink, turning Mute when checked, with a
 * strikethrough that draws left to right over 200ms (instant with Reduce
 * Motion). Wraps freely; the strike follows each line.
 */
export function CheckText({ checked, reduceMotion, role, children }: CheckTextProps) {
  const progress = useToggleProgress(checked, STRIKE_MS, reduceMotion);
  const [lines, setLines] = useState<Line[]>([]);

  const onTextLayout = (e: NativeSyntheticEvent<TextLayoutEventData>) => {
    const next = e.nativeEvent.lines
      .filter((l) => l.width > 0)
      .map((l) => ({ x: l.x, y: l.y, width: l.width, height: l.height }));
    setLines((prev) =>
      prev.length === next.length &&
      prev.every(
        (p, i) => p.x === next[i].x && p.y === next[i].y && p.width === next[i].width && p.height === next[i].height,
      )
        ? prev
        : next,
    );
  };

  return (
    <View style={styles.textWrap}>
      <Text role={role} color={checked ? 'mute' : 'ink'} onTextLayout={onTextLayout}>
        {children}
      </Text>
      {lines.map((line, i) => (
        <StrikeLine key={i} line={line} index={i} count={lines.length} progress={progress} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderWidth: BORDER,
    borderColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
  },
  strike: {
    position: 'absolute',
    height: 1.5,
    backgroundColor: colors.mute,
  },
});
