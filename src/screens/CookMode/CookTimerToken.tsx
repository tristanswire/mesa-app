import { Bell, Timer } from 'lucide-react-native';
import React, { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Text } from '../../components/Text';
import type { CookStepType } from '../../lib/cookTextSize';
import type { CookPalette } from '../../theme';
import type { TimerStatus } from './useTimerManager';

type Props = {
  /** The step's own phrase ("5 to 6 minutes"). */
  phrase: string;
  status: TimerStatus;
  remainingSeconds: number;
  colors: CookPalette['timer'];
  /** The step text's type: the token matches it. */
  type: CookStepType;
  reduceMotion: boolean;
  onPress: () => void;
};

const PAD_H = 8;
const MARGIN_V = 2;
const BORDER = 1.5;
const MIN_HIT = 44;
/** Ring spread and period for a finished timer. */
const RING_SPREAD = 6;
const RING_PERIOD_MS = 1600;

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/**
 * The time phrase inside a Cook Mode step, as a tappable token the same shape
 * as an ingredient chip. Idle shows the phrase; running shows an m:ss
 * countdown; finished shows "Time's up" with a bell and a ring pulsing out
 * from its edge every 1.6s (no ring with Reduce Motion). Every state draws the
 * same 1.5 border (the fill's own color when it has no visible edge), so the
 * token never changes size. Tapping is handled by the caller: idle starts,
 * running cancels, finished returns to idle.
 */
export function CookTimerToken({ phrase, status, remainingSeconds, colors, type, reduceMotion, onPress }: Props) {
  const tone = status === 'running' ? colors.running : status === 'completed' ? colors.done : colors.idle;
  const Icon = status === 'completed' ? Bell : Timer;

  const text = status === 'running' ? formatTime(remainingSeconds) : status === 'completed' ? "Time's up" : phrase;
  const accessibilityLabel =
    status === 'running'
      ? `Timer running, ${formatTime(remainingSeconds)} left. Double tap to cancel.`
      : status === 'completed'
        ? 'Timer done. Double tap to dismiss.'
        : `Timer: ${phrase}. Double tap to start.`;

  // Same row height as the step text: line + border + margin.
  const lineHeight = type.lineHeight - MARGIN_V * 2 - BORDER * 2;
  const height = lineHeight + BORDER * 2;
  const slop = Math.max(0, Math.ceil((MIN_HIT - height) / 2));

  const pulse = useSharedValue(0);
  const pulsing = status === 'completed' && !reduceMotion;
  useEffect(() => {
    if (pulsing) {
      pulse.value = 0;
      pulse.value = withRepeat(
        withTiming(1, { duration: RING_PERIOD_MS, easing: Easing.out(Easing.quad) }),
        -1,
        false,
      );
    } else {
      cancelAnimation(pulse);
      pulse.value = 0;
    }
    return () => cancelAnimation(pulse);
  }, [pulsing, pulse]);

  const ringStyle = useAnimatedStyle(() => {
    const spread = pulse.value * RING_SPREAD;
    return {
      top: -spread,
      bottom: -spread,
      left: -spread,
      right: -spread,
      borderRadius: 10 + spread,
      opacity: 1 - pulse.value,
    };
  });

  return (
    <View style={styles.wrap}>
      {pulsing ? (
        <Animated.View pointerEvents="none" style={[styles.ring, { borderColor: tone.border }, ringStyle]} />
      ) : null}
      <Pressable
        onPress={onPress}
        hitSlop={{ top: slop, bottom: slop, left: 4, right: 4 }}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={({ pressed }) => [
          styles.token,
          { backgroundColor: tone.background, borderColor: tone.border },
          pressed && styles.pressed,
        ]}
      >
        <Icon size={20} strokeWidth={1.8} color={tone.icon} />
        <Text
          role="cookStep"
          color={tone.text}
          // The idle phrase wraps inside the token rather than being cut off,
          // so the duration always shows; m:ss and "Time's up" are short.
          numberOfLines={status === 'idle' ? undefined : 1}
          allowFontScaling={false}
          style={{
            flexShrink: 1,
            fontSize: type.fontSize,
            lineHeight,
            letterSpacing: type.letterSpacing,
            fontVariant: status === 'running' ? ['tabular-nums'] : undefined,
          }}
        >
          {text}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginVertical: MARGIN_V,
    maxWidth: '100%',
    flexShrink: 1,
  },
  token: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minWidth: MIN_HIT,
    paddingHorizontal: PAD_H,
    borderRadius: 10,
    borderWidth: BORDER,
  },
  ring: {
    position: 'absolute',
    borderWidth: BORDER,
  },
  pressed: {
    opacity: 0.85,
  },
});
