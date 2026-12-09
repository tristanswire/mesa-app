import { ArrowRight } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { colors } from '../../theme';
import { Text } from '../Text';

export interface PillButtonProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Full-width Terracotta pill: 52 tall, radius 26, Cream 17/600 label and a
 * Lucide arrow-right 20 (Import, Edit name). Like BottomActionBar's button,
 * but in the flow of the layout instead of pinned.
 */
export function PillButton({ label, onPress, disabled = false, accessibilityHint, style }: PillButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.pill, disabled && styles.disabled, pressed && styles.pressed, style]}
    >
      <Text role="actionButton" numberOfLines={1} maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
      <ArrowRight size={20} color={colors.cream} strokeWidth={1.5} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: 52,
    borderRadius: 26,
    paddingHorizontal: 24,
    backgroundColor: colors.terracotta,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  disabled: {
    opacity: 0.4,
  },
  pressed: {
    opacity: 0.8,
  },
});
