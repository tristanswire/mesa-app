import * as Haptics from 'expo-haptics';
import { ImpactFeedbackStyle } from 'expo-haptics';
import React, { useEffect, useRef, useState } from 'react';
import { type LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
import { Plus, type LucideProps } from 'lucide-react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useLiveReduceMotion } from '../../hooks/useLiveReduceMotion';
import { colors, spacing } from '../../theme';
import { Text } from '../Text';

type LucideIcon = React.ComponentType<LucideProps>;

const CAPSULE_HEIGHT = 64;
const ITEM_SIZE = 44;

/** Motion #4: the active pill slides and resizes on a 220ms spring, small overshoot. */
const PILL_SPRING = { duration: 220, dampingRatio: 0.78 } as const;
/** Motion #5: the "+" turns 45° (an ×) while the Import sheet is open. */
const ADD_TURN_MS = 200;

/**
 * Bottom scroll padding for screens under the capsule, on top of the safe-area
 * inset: 64 capsule + 24 gap + 24 breathing room above the last item.
 */
export const CAPSULE_NAV_CLEARANCE = 112;

export interface CapsuleNavItem {
  key: string;
  label: string;
  icon: LucideIcon;
}

export interface CapsuleNavProps {
  tabs: CapsuleNavItem[];
  activeKey: string;
  onTabPress: (key: string) => void;
  /** The trailing "+" — the app's single Add a recipe entry point. */
  onAddPress: () => void;
  /** The Import sheet is open: the "+" is turned 45° into an ×. */
  addOpen?: boolean;
}

/**
 * Floating Ink pill that replaces the bottom tab bar. Presentational only:
 * positioning (inset from the screen edges and safe area) is the caller's job,
 * so Showcase can render it inline.
 *
 * Labels are capped for Dynamic Type — like the system tab bar, the capsule's
 * height is fixed, and screen content (which scrolls under it) is where large
 * text sizes apply.
 */
export function CapsuleNav({ tabs, activeKey, onTabPress, onAddPress, addOpen = false }: CapsuleNavProps) {
  const reduceMotion = useLiveReduceMotion();
  const handleAdd = () => {
    void Haptics.impactAsync(ImpactFeedbackStyle.Light);
    onAddPress();
  };

  // ── Motion #4: one pill behind the tabs, following the active one ──────
  // Each tab's frame within the row, measured; the pill springs to the
  // active tab's. Until the first measurement it stays hidden, then jumps.
  const [frames, setFrames] = useState<Record<string, { x: number; width: number }>>({});
  const pillX = useSharedValue(0);
  const pillWidth = useSharedValue(0);
  const pillPlaced = useRef(false);
  const active = frames[activeKey];

  useEffect(() => {
    if (!active) return;
    if (!pillPlaced.current || reduceMotion) {
      pillPlaced.current = true;
      pillX.value = active.x;
      pillWidth.value = active.width;
      return;
    }
    pillX.value = withSpring(active.x, PILL_SPRING);
    pillWidth.value = withSpring(active.width, PILL_SPRING);
  }, [active?.x, active?.width, reduceMotion]); // eslint-disable-line react-hooks/exhaustive-deps

  const onTabLayout = (key: string) => (e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    setFrames((prev) => (prev[key]?.x === x && prev[key]?.width === width ? prev : { ...prev, [key]: { x, width } }));
  };

  const pillStyle = useAnimatedStyle(() => ({
    opacity: pillWidth.value > 0 ? 1 : 0,
    width: pillWidth.value,
    transform: [{ translateX: pillX.value }],
  }));

  // ── Motion #5: the "+" turns into an × while Import is open ────────────
  const turn = useSharedValue(addOpen ? 1 : 0);
  useEffect(() => {
    const target = addOpen ? 1 : 0;
    turn.value = reduceMotion
      ? target
      : withTiming(target, { duration: ADD_TURN_MS, easing: Easing.out(Easing.cubic) });
  }, [addOpen, reduceMotion, turn]);
  const turnStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 45}deg` }] }));

  return (
    <View style={styles.capsule} accessibilityRole="tablist">
      <View style={styles.tabs}>
        <Animated.View pointerEvents="none" style={[styles.pill, pillStyle]} />
        {tabs.map((tab) => {
          const isActive = tab.key === activeKey;
          const Icon = tab.icon;
          return (
            <Pressable
              key={tab.key}
              onLayout={onTabLayout(tab.key)}
              onPress={() => onTabPress(tab.key)}
              accessibilityRole="tab"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected: isActive }}
              style={({ pressed }) => [
                isActive ? styles.activeItem : styles.iconItem,
                pressed && styles.pressed,
              ]}
            >
              <Icon
                size={22}
                color={isActive ? colors.cream : colors.muteOnDark}
                strokeWidth={1.6}
              />
              {isActive && (
                <Text
                  role="caption"
                  color="cream"
                  style={styles.activeLabel}
                  maxFontSizeMultiplier={1.2}
                  numberOfLines={1}
                >
                  {tab.label}
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>

      <View style={styles.divider} />

      <Pressable
        onPress={handleAdd}
        accessibilityRole="button"
        accessibilityLabel="Add a recipe"
        testID="nav-add-recipe"
        style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}
      >
        <Animated.View style={turnStyle}>
          <Plus size={22} color={colors.ink} strokeWidth={2} />
        </Animated.View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  capsule: {
    height: CAPSULE_HEIGHT,
    borderRadius: CAPSULE_HEIGHT / 2,
    backgroundColor: colors.ink,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: (CAPSULE_HEIGHT - ITEM_SIZE) / 2,
    boxShadow: '0 12px 32px rgba(31, 28, 25, 0.28)',
  },
  tabs: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  iconItem: {
    width: ITEM_SIZE,
    height: ITEM_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The active tab's content; the pill behind it (below) is drawn once and
  // slides between tabs.
  activeItem: {
    height: ITEM_SIZE,
    borderRadius: ITEM_SIZE / 2,
    paddingHorizontal: spacing.base,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  pill: {
    position: 'absolute',
    left: 0,
    top: 0,
    height: ITEM_SIZE,
    borderRadius: ITEM_SIZE / 2,
    // Cream at 14% over Ink; Cream label on it is 10.15:1.
    backgroundColor: 'rgba(247, 242, 234, 0.14)',
  },
  activeLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontWeight: '600',
    fontSize: 14,
  },
  divider: {
    width: 1,
    height: 28,
    marginHorizontal: spacing.md,
    backgroundColor: 'rgba(247, 242, 234, 0.18)',
  },
  addButton: {
    width: ITEM_SIZE,
    height: ITEM_SIZE,
    borderRadius: ITEM_SIZE / 2,
    backgroundColor: colors.oat,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.8,
  },
});
