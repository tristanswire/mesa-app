import { Check, Square, Timer } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, Text as RNText, View } from 'react-native';
import { colors } from '../../theme';

export type TimerStatus = 'idle' | 'running' | 'completed';

export interface TimerTokenProps {
  label: string;
  status?: TimerStatus;
  remainingSeconds?: number;
  theme?: 'dark' | 'light';
  /**
   * Cook Mode on Ink: a 1.5 edge in muteOnDark once the pill is running or
   * done, since the Terracotta (2.18:1) and Mute (2.30:1) fills alone don't
   * stand out from Ink. The idle pill's edge matches its Oat fill, so the pill
   * keeps one size in every state. Off by default.
   */
  outlined?: boolean;
  onPress?: () => void;
}

// Larger, non-bold pill that reads as a clear button affordance while still
// flowing inline with the surrounding step text (20pt in onboarding and
// StepCard, 28pt and up in Cook Mode). Idle background flips by
// surface — Oat on Ink, Terracotta on Cream — so the pill always has enough
// contrast against the page. Running state is Terracotta in both modes so a
// counting-down timer reads the same regardless of theme.
export function TimerToken({
  label,
  status = 'idle',
  remainingSeconds = 0,
  theme = 'dark',
  outlined = false,
  onPress,
}: TimerTokenProps) {
  const { bg, fg } = colorsForState(status, theme);
  const edge = outlined
    ? { borderWidth: 1.5, borderColor: status === 'idle' ? bg : colors.muteOnDark }
    : null;

  let displayText: string;
  if (status === 'running') {
    displayText = formatTime(remainingSeconds);
  } else if (status === 'completed') {
    displayText = `Done · ${label}`;
  } else {
    displayText = label;
  }

  return (
    // Rendered as a flex item inside the CookMode step-body wrapping row
    // (Phase 3.24). The chip is 30pt tall (33 with Cook Mode's outline) —
    // paddingVertical 3 on a 24pt label lineHeight — so it is no taller than
    // the step text's line and doesn't grow the row it lands in. No translateY / alignSelf hacks
    // needed: the parent's alignItems: center handles vertical alignment.
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={`Timer: ${label}, ${status}`}
      accessibilityHint={
        status === 'idle'
          ? 'Double tap to start timer'
          : status === 'running'
            ? 'Double tap to cancel timer'
            : 'Double tap to dismiss'
      }
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: bg },
        edge,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.chipContent}>
        {status === 'idle' && (
          <Timer size={16} strokeWidth={1.5} color={fg} />
        )}
        {status === 'running' && (
          <Square size={16} strokeWidth={1.5} color={fg} fill={fg} />
        )}
        {status === 'completed' && (
          <Check size={16} strokeWidth={1.5} color={fg} />
        )}
        <RNText
          numberOfLines={1}
          ellipsizeMode="tail"
          style={[styles.label, { color: fg }]}
        >
          {displayText}
        </RNText>
      </View>
    </Pressable>
  );
}

function colorsForState(
  status: TimerStatus,
  theme: 'dark' | 'light',
): { bg: string; fg: string } {
  if (status === 'running') {
    return { bg: colors.terracotta, fg: colors.cream };
  }
  if (status === 'completed') {
    return { bg: colors.mute, fg: colors.cream };
  }
  // Idle — flips by surface so the pill always reads
  return theme === 'dark'
    ? { bg: colors.oat, fg: colors.ink }
    : { bg: colors.terracotta, fg: colors.cream };
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  chipContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  label: {
    fontSize: 20,
    fontWeight: '500',
    lineHeight: 24,
  },
  pressed: {
    opacity: 0.85,
  },
});
