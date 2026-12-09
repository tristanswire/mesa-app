import { ArrowRight, ChevronRight, type LucideIcon } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from '../../components/Text';
import { colors, withAlpha } from '../../theme';

const RULE = withAlpha(colors.ink, 0.14);

/** Full-width Terracotta pill: 52 tall, radius 26, Cream 17/600 label and an arrow. */
export function PrimaryPill({
  label,
  onPress,
  disabled = false,
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.primary, disabled && styles.disabled, pressed && styles.pressed, style]}
    >
      <Text role="actionButton" numberOfLines={1} maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
      <ArrowRight size={20} color={colors.cream} strokeWidth={1.5} />
    </Pressable>
  );
}

/** Error-state Oat pill: 48 tall, radius 24, an Ink icon 18 and a 15/600 label. */
export function OatPill({ icon: Icon, label, onPress }: { icon: LucideIcon; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.oatPill, pressed && styles.pressed]}
    >
      <Icon size={18} color={colors.ink} strokeWidth={1.5} />
      <Text role="pillLabel" numberOfLines={2} style={styles.shrink}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * Photo mode row: 76 tall, rules above and below, a 48 Oat circle with an
 * Ink icon 22, a 18/600 title over a 14 Mute subline, and a chevron.
 */
export function PhotoRow({
  icon: Icon,
  title,
  subtitle,
  onPress,
  last = false,
  disabled = false,
}: {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  onPress: () => void;
  last?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={subtitle}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.photoRow, last && styles.photoRowLast, pressed && styles.pressed]}
    >
      <View style={styles.photoIcon}>
        <Icon size={22} color={colors.ink} strokeWidth={1.5} />
      </View>
      <View style={styles.photoText}>
        <Text role="listTitle">{title}</Text>
        <Text role="countLabel">{subtitle}</Text>
      </View>
      <ChevronRight size={20} color={colors.ink} strokeWidth={1.5} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  primary: {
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
  oatPill: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 140,
    minHeight: 48,
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 6,
    backgroundColor: colors.oat,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  shrink: {
    flexShrink: 1,
  },
  photoRow: {
    minHeight: 76,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderTopWidth: 1,
    borderTopColor: RULE,
  },
  photoRowLast: {
    borderBottomWidth: 1,
    borderBottomColor: RULE,
  },
  photoIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.oat,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoText: {
    flex: 1,
    gap: 3,
  },
});
