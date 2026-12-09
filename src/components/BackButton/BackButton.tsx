import { ChevronLeft } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { colors } from '../../theme';

export interface BackButtonProps {
  onPress: () => void;
  /** Oat on Cream screens (default); Cream over a photo (Recipe Detail). */
  tone?: 'oat' | 'cream';
  accessibilityLabel?: string;
}

/** 44 circle with an Ink chevron-left 22. Label "Back". */
export function BackButton({ onPress, tone = 'oat', accessibilityLabel = 'Back' }: BackButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: tone === 'cream' ? colors.cream : colors.oat },
        pressed && styles.pressed,
      ]}
    >
      <ChevronLeft size={22} color={colors.ink} strokeWidth={1.5} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
});
