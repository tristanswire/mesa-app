import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors } from '../../theme';
import { Text } from '../Text';

export type SegmentOption<T> = {
  value: T;
  label: string;
  /** Read by VoiceOver in place of `label` ("4 servings" for "4"). */
  accessibilityLabel?: string;
};

export interface SegmentedControlProps<T> {
  /** The caps label above the track ("SERVINGS"); also the radio group's name. */
  label: string;
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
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
  options,
  value,
  onChange,
}: SegmentedControlProps<T>) {
  return (
    <View style={styles.group}>
      <Text role="controlLabel">{label}</Text>
      <View style={styles.track} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {options.map((option) => {
          const active = option.value === value;
          return (
            <Pressable
              key={String(option.value)}
              onPress={() => {
                if (!active) onChange(option.value);
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              accessibilityLabel={option.accessibilityLabel ?? option.label}
              style={[styles.segment, active && styles.active]}
            >
              <Text role={active ? 'segmentActive' : 'segment'} numberOfLines={1}>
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
  segment: {
    minHeight: 36,
    minWidth: 44,
    borderRadius: 18,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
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

