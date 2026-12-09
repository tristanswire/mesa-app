import type { LucideIcon } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors } from '../../theme';
import { Text } from '../Text';

export type SegmentOption<T> = {
  value: T;
  label: string;
  /** Read by VoiceOver in place of `label` ("4 servings" for "4"). */
  accessibilityLabel?: string;
  /** An Ink (active) or Mute (inactive) icon before the label, 18. */
  icon?: LucideIcon;
};

export interface SegmentedControlProps<T> {
  /** The caps label above the track ("SERVINGS"); also the radio group's name. */
  label: string;
  /** Keep the label for VoiceOver only, with nothing drawn above the track. */
  hideLabel?: boolean;
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /**
   * 'md' (default): 44 track, 36 segments, sized to their labels.
   * 'lg': Import's method control, a full-width 48 track (radius 24) of equal
   * 40-tall segments (radius 20).
   * 'sm': Profile's compact Default units, a 36 track (radius 18, padding 3)
   * of 30-tall segments (radius 15, padding 0 14).
   */
  size?: 'sm' | 'md' | 'lg';
}

/**
 * A caps label (11/600 Mute), then 6 below it an Oat track (44 tall, radius
 * 22, padding 4, gap 2) of segments (36 tall, radius 18, min width 44,
 * padding 14, 15px). Active: white, Ink 600, a soft shadow; inactive:
 * transparent, Mute 500. Exposed as a radio group. Heights are minimums so
 * the labels never clip at large Dynamic Type.
 */
export function SegmentedControl<T extends string | number>({
  label,
  hideLabel = false,
  options,
  value,
  onChange,
  size = 'md',
}: SegmentedControlProps<T>) {
  const large = size === 'lg';
  const small = size === 'sm';
  return (
    <View style={styles.group}>
      {!hideLabel && <Text role="controlLabel">{label}</Text>}
      <View
        style={[styles.track, large && styles.trackLarge, small && styles.trackSmall]}
        accessibilityRole="radiogroup"
        accessibilityLabel={label}
      >
        {options.map((option) => {
          const active = option.value === value;
          const Icon = option.icon;
          return (
            <Pressable
              key={String(option.value)}
              onPress={() => {
                if (!active) onChange(option.value);
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              accessibilityLabel={option.accessibilityLabel ?? option.label}
              style={[
                styles.segment,
                large && styles.segmentLarge,
                small && styles.segmentSmall,
                active && styles.active,
              ]}
            >
              {Icon && <Icon size={18} color={active ? colors.ink : colors.mute} strokeWidth={1.5} />}
              <Text role={active ? 'segmentActive' : 'segment'} numberOfLines={1} maxFontSizeMultiplier={large ? 1.4 : undefined}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: 6,
  },
  track: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    minHeight: 44,
    borderRadius: 22,
    padding: 4,
    gap: 2,
    backgroundColor: colors.oat,
  },
  trackLarge: {
    alignSelf: 'stretch',
    minHeight: 48,
    borderRadius: 24,
  },
  trackSmall: {
    minHeight: 36,
    borderRadius: 18,
    padding: 3,
  },
  segment: {
    minHeight: 36,
    minWidth: 44,
    borderRadius: 18,
    paddingHorizontal: 14,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentLarge: {
    flex: 1,
    minHeight: 40,
    borderRadius: 20,
    paddingHorizontal: 8,
  },
  segmentSmall: {
    minHeight: 30,
    borderRadius: 15,
  },
  active: {
    backgroundColor: colors.white,
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 1.5,
    elevation: 1,
  },
});

