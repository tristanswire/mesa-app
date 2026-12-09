import { useNavigation } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import {
  Keyboard,
  type KeyboardEvent,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BackButton } from '../../components/BackButton';
import { BOTTOM_ACTION_BAR_HEIGHT, BottomActionBar } from '../../components/BottomActionBar';
import { Text } from '../../components/Text';
import { useLiveReduceMotion } from '../../hooks/useLiveReduceMotion';
import { colors } from '../../theme';

const SIDE = 20;
const TOP_ROW_HEIGHT = 44;
export const ONBOARDING_STEPS = 3;

/** Motion #9: the headline rises this far and fades in. */
const RISE = 12;
const RISE_MS = 300;

/**
 * The headline's entrance (Motion #9): it rises 12 and fades in over 300ms
 * when the screen appears. Instant with Reduce Motion.
 */
export function RiseIn({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduceMotion = useLiveReduceMotion();
  const progress = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) {
      progress.value = 1;
      return;
    }
    progress.value = withTiming(1, { duration: RISE_MS, easing: Easing.out(Easing.cubic) });
    // Once, on the screen's first appearance.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const animated = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * RISE }],
  }));

  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

export interface OnboardingFrameProps {
  /** 1-based screen number, for the "01 / 03" counter. */
  step: number;
  /** BottomActionBar label. */
  action: string;
  onAction: () => void;
  /** Lift the action bar above the keyboard (the name screen). */
  keyboardAware?: boolean;
  children: React.ReactNode;
}

/**
 * Every onboarding screen: Cream, no nav, a 44-tall top row (the "mesa"
 * wordmark on the first screen, BackButton on the others, and the counter on
 * the right), scrolling content, and a BottomActionBar. Top padding is safe
 * area + 15, side margin 20.
 */
export function OnboardingFrame({ step, action, onAction, keyboardAware = false, children }: OnboardingFrameProps) {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const lift = useSharedValue(0);

  useEffect(() => {
    if (!keyboardAware) return;
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const onShow = (e: KeyboardEvent) => {
      // The bar's own bottom padding already clears the home indicator, which
      // the keyboard covers; lift it by the rest.
      const height = Math.max(0, e.endCoordinates.height - insets.bottom);
      setKeyboardHeight(height);
      lift.value = withTiming(height, { duration: e.duration || 250 });
    };
    const onHide = (e: KeyboardEvent) => {
      setKeyboardHeight(0);
      lift.value = withTiming(0, { duration: e.duration || 250 });
    };
    const show = Keyboard.addListener(showEvent, onShow);
    const hide = Keyboard.addListener(hideEvent, onHide);
    return () => {
      show.remove();
      hide.remove();
    };
  }, [keyboardAware, lift, insets.bottom]);

  const barStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -lift.value }] }));
  const counter = `${String(step).padStart(2, '0')} / ${String(ONBOARDING_STEPS).padStart(2, '0')}`;

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <View style={[styles.topRow, { marginTop: insets.top + 15 }]}>
        {step === 1 ? (
          <Text role="wordmark" maxFontSizeMultiplier={1.2} accessibilityRole="header">
            mesa
          </Text>
        ) : (
          <BackButton onPress={() => navigation.goBack()} />
        )}
        <Text
          role="flowLabel"
          color="mute"
          accessibilityLabel={`Step ${step} of ${ONBOARDING_STEPS}`}
          maxFontSizeMultiplier={1.4}
        >
          {counter}
        </Text>
      </View>

      <ScrollView
        style={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={{
          paddingHorizontal: SIDE,
          paddingBottom: BOTTOM_ACTION_BAR_HEIGHT + 24 + keyboardHeight,
        }}
      >
        {children}
      </ScrollView>

      <Animated.View style={[StyleSheet.absoluteFill, barStyle]} pointerEvents="box-none">
        <BottomActionBar label={action} onPress={onAction} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.cream,
  },
  topRow: {
    height: TOP_ROW_HEIGHT,
    minHeight: TOP_ROW_HEIGHT,
    paddingHorizontal: SIDE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  scroll: {
    flex: 1,
  },
});
