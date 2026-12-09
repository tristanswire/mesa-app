import { ArrowRight } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, withAlpha } from '../../theme';
import { Text } from '../Text';

/** Total height, safe area included. Scroll content above it pads by this much. */
export const BOTTOM_ACTION_BAR_HEIGHT = 104;

export interface BottomActionBarProps {
  label: string;
  onPress: () => void;
  /** A 1px Ink 10% rule along the top edge, for screens whose content scrolls under it. */
  topRule?: boolean;
  accessibilityHint?: string;
}

/**
 * The cooking flow's pinned action: a Cream bar fixed to the bottom, 104 tall
 * with the safe area, holding one full-width Terracotta button (52 tall,
 * radius 26, Cream 17/600 label and an arrow). Padding 14 / 20 / 38 clears
 * the home indicator on every iPhone, so the bar's height never changes.
 */
export function BottomActionBar({ label, onPress, topRule, accessibilityHint }: BottomActionBarProps) {
  return (
    <View style={[styles.bar, topRule && styles.rule]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={accessibilityHint}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        {/* Capped so the label always fits the 52pt button at the largest
            Dynamic Type; it still grows 30%. */}
        <Text role="actionButton" numberOfLines={1} maxFontSizeMultiplier={1.3}>
          {label}
        </Text>
        <ArrowRight size={20} color={colors.cream} strokeWidth={1.5} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: BOTTOM_ACTION_BAR_HEIGHT,
    paddingTop: 14,
    paddingHorizontal: 20,
    paddingBottom: 38,
    backgroundColor: colors.cream,
  },
  rule: {
    borderTopWidth: 1,
    borderTopColor: withAlpha(colors.ink, 0.1),
  },
  button: {
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.terracotta,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 20,
  },
  pressed: {
    opacity: 0.85,
  },
});
