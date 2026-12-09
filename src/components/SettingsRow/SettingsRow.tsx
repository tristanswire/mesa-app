import type { LucideIcon } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, withAlpha } from '../../theme';
import { Text } from '../Text';

const RULE = withAlpha(colors.ink, 0.14);

export interface SettingsRowProps {
  label: string;
  /** 17 Mute text on the right ("Tristan", "Add"). */
  value?: string;
  /** An 18 Mute icon on the right, after the value (chevron, share, mail). */
  icon?: LucideIcon;
  /**
   * A control on the right in place of value and icon (Default units). The
   * row itself then isn't pressable; the control is.
   */
  accessory?: React.ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  /** The last row of a group also gets a bottom rule. */
  last?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

/**
 * Profile's settings row: at least 56 tall, a 1px Ink 14% top rule (and a
 * bottom rule on the last row of a group), a 17/500 Ink label on the left and,
 * on the right, a 17 Mute value and/or an 18 Mute icon, gap 8. With
 * `onPress`, the whole row is the tap target.
 */
export function SettingsRow({
  label,
  value,
  icon: Icon,
  accessory,
  onPress,
  disabled = false,
  last = false,
  accessibilityLabel,
  accessibilityHint,
}: SettingsRowProps) {
  const content = (
    <>
      <Text role="rowLabel" style={styles.label}>
        {label}
      </Text>
      {accessory ?? (
        <View style={styles.trailing}>
          {value ? (
            <Text role="rowValue" numberOfLines={1} style={styles.value}>
              {value}
            </Text>
          ) : null}
          {Icon ? <Icon size={18} color={colors.mute} strokeWidth={1.5} /> : null}
        </View>
      )}
    </>
  );

  if (!onPress || accessory) {
    return <View style={[styles.row, last && styles.last]}>{content}</View>;
  }

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (value ? `${label}, ${value}` : label)}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.row, last && styles.last, disabled && styles.disabled, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 56,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: RULE,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    columnGap: 12,
    rowGap: 6,
  },
  last: {
    borderBottomWidth: 1,
    borderBottomColor: RULE,
  },
  label: {
    flexGrow: 1,
    flexShrink: 1,
  },
  trailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
    marginLeft: 'auto',
  },
  value: {
    flexShrink: 1,
  },
  disabled: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.7,
  },
});
