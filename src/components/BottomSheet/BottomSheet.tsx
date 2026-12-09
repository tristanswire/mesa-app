import { X } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Keyboard,
  type KeyboardEvent,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLiveReduceMotion } from '../../hooks/useLiveReduceMotion';
import { colors, withAlpha } from '../../theme';
import { Text } from '../Text';

/** Slide in and out (or fade, with Reduce Motion). */
export const SHEET_DURATION_MS = 250;
const EASE_OUT = Easing.out(Easing.cubic);
/** The scrim: Ink at 55%. */
export const SCRIM_COLOR = withAlpha(colors.ink, 0.55);
/** A drag past this, or a fast flick, closes the sheet. */
const DISMISS_DISTANCE = 80;
const DISMISS_VELOCITY = 800;
/** Room left above the sheet at its tallest, under the status bar. */
const TOP_GAP = 12;

export interface BottomSheetProps {
  /** Drives the slide in and out. The sheet stays mounted until it has slid out. */
  open: boolean;
  /** Close, a scrim tap, a drag down or the VoiceOver escape gesture asked to close. */
  onRequestClose: () => void;
  /** After the exit animation has finished. */
  onClosed?: () => void;
  /**
   * The 32/700 header title. Without one, the header is just the Close button
   * at the top right, 10 below the grabber (Import's error state).
   */
  title?: string;
  /** Drag and scrim taps don't close it; Close and the escape gesture still do. */
  locked?: boolean;
  /** Draw the Ink 55% scrim. Off when the caller keeps its own (Import). */
  scrim?: boolean;
  /**
   * 'modal' (default) presents in a transparent RN Modal, above everything,
   * tab bar included. 'inline' fills its parent, for a caller that is itself
   * a modal screen (Import).
   */
  presentation?: 'modal' | 'inline';
  closeAccessibilityLabel?: string;
  /**
   * The most height the caller's content can take without scrolling, at the
   * current keyboard and type size (the body's bottom padding already taken
   * off). Lets content shrink (Type mode's text box) before anything clips.
   */
  onBodyMaxHeight?: (height: number) => void;
  children: React.ReactNode;
}

/**
 * Mesa's bottom sheet. Cream, top radius 30, padding 12 / 24 / 0, as tall as
 * its content (capped below the status bar, the body scrolls past that), and
 * it rides above the keyboard. A 36×5 grabber, then either a title row (title
 * 32/700 on the left, a 44 Oat Close circle on the right, 18 below the
 * grabber) or the Close button alone (10 below). Ink 55% scrim.
 *
 * Dragging the grabber down or tapping the scrim closes it unless `locked`.
 * Slides in and out over 250ms ease-out; with Reduce Motion it fades. VoiceOver
 * stays inside it (accessibilityViewIsModal), lands on the title on open, and
 * the escape gesture closes it.
 */
export function BottomSheet({
  open,
  onRequestClose,
  onClosed,
  title,
  locked = false,
  scrim = true,
  presentation = 'modal',
  closeAccessibilityLabel = 'Close',
  onBodyMaxHeight,
  children,
}: BottomSheetProps) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const reduceMotion = useLiveReduceMotion();
  const [mounted, setMounted] = useState(open);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [headerHeight, setHeaderHeight] = useState(0);
  const focusTarget = useRef<View>(null);

  // 0 = shown, 1 = hidden (translated a full window down, or faded out).
  const hidden = useSharedValue(1);
  const drag = useSharedValue(0);
  const keyboardOffset = useSharedValue(0);

  if (open && !mounted) setMounted(true);

  const finishClose = useCallback(() => {
    setMounted(false);
    onClosed?.();
  }, [onClosed]);

  useEffect(() => {
    if (!mounted) return;
    if (open) {
      drag.value = 0;
      hidden.value = withTiming(0, { duration: SHEET_DURATION_MS, easing: EASE_OUT });
      // Land VoiceOver on the title (or Close) once the sheet is in.
      const timer = setTimeout(() => {
        if (focusTarget.current) AccessibilityInfo.sendAccessibilityEvent(focusTarget.current, 'focus');
      }, SHEET_DURATION_MS);
      return () => clearTimeout(timer);
    }
    hidden.value = withTiming(1, { duration: SHEET_DURATION_MS, easing: EASE_OUT }, (finished) => {
      if (finished) runOnJS(finishClose)();
    });
    return undefined;
  }, [open, mounted]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ride above the keyboard, on the keyboard's own timing.
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const onShow = (e: KeyboardEvent) => {
      const height = e.endCoordinates.height;
      setKeyboardHeight(height);
      keyboardOffset.value = withTiming(height, { duration: e.duration || SHEET_DURATION_MS });
    };
    const onHide = (e: KeyboardEvent) => {
      setKeyboardHeight(0);
      keyboardOffset.value = withTiming(0, { duration: e.duration || SHEET_DURATION_MS });
    };
    const show = Keyboard.addListener(showEvent, onShow);
    const hide = Keyboard.addListener(hideEvent, onHide);
    return () => {
      show.remove();
      hide.remove();
    };
  }, [keyboardOffset]);

  const maxSheetHeight = Math.max(200, windowHeight - insets.top - TOP_GAP - keyboardHeight);
  const bottomPadding = keyboardHeight > 0 ? 16 : insets.bottom + 24;
  const maxBodyHeight = Math.max(0, maxSheetHeight - 12 - headerHeight);

  // Room for the caller's content: the body's cap less its bottom padding.
  const contentRoom = Math.max(0, maxBodyHeight - bottomPadding);
  useEffect(() => {
    if (headerHeight > 0) onBodyMaxHeight?.(contentRoom);
  }, [contentRoom, headerHeight, onBodyMaxHeight]);

  const pan = Gesture.Pan()
    .activeOffsetY(6)
    .onUpdate((e) => {
      // Locked: a little give, then it springs back.
      drag.value = locked ? Math.max(0, e.translationY) * 0.15 : Math.max(0, e.translationY);
    })
    .onEnd((e) => {
      const dismiss = !locked && (e.translationY > DISMISS_DISTANCE || e.velocityY > DISMISS_VELOCITY);
      if (dismiss) {
        runOnJS(onRequestClose)();
      } else {
        drag.value = withTiming(0, { duration: 180, easing: EASE_OUT });
      }
    });

  const scrimStyle = useAnimatedStyle(() => ({ opacity: 1 - hidden.value }));
  const sheetStyle = useAnimatedStyle(() =>
    reduceMotion
      ? { opacity: 1 - hidden.value, transform: [{ translateY: drag.value }] }
      : { opacity: 1, transform: [{ translateY: hidden.value * windowHeight + drag.value }] },
  );
  const keyboardStyle = useAnimatedStyle(() => ({ bottom: keyboardOffset.value }));

  if (!mounted) return null;

  const body = (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {scrim && (
        <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, scrimStyle]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={locked ? undefined : onRequestClose}
            accessible={false}
            importantForAccessibility="no"
          />
        </Animated.View>
      )}
      <Animated.View style={[styles.anchor, keyboardStyle]} pointerEvents="box-none">
        <Animated.View
          style={[styles.sheet, { maxHeight: maxSheetHeight }, sheetStyle]}
          accessibilityViewIsModal
          onAccessibilityEscape={onRequestClose}
        >
          <GestureDetector gesture={pan}>
            <View style={styles.grabberArea} accessible={false}>
              <View style={styles.grabber} />
            </View>
          </GestureDetector>

          <View onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}>
            {title ? (
              <View style={styles.titleRow}>
                <View ref={focusTarget} accessible style={styles.titleWrap}>
                  <Text role="sheetTitle" accessibilityRole="header">
                    {title}
                  </Text>
                </View>
                <CloseButton label={closeAccessibilityLabel} onPress={onRequestClose} />
              </View>
            ) : (
              <View style={styles.closeOnlyRow}>
                <View ref={focusTarget} collapsable={false}>
                  <CloseButton label={closeAccessibilityLabel} onPress={onRequestClose} />
                </View>
              </View>
            )}
          </View>

          <ScrollView
            style={{ maxHeight: maxBodyHeight }}
            contentContainerStyle={{ paddingBottom: bottomPadding }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            {children}
          </ScrollView>
        </Animated.View>
      </Animated.View>
    </View>
  );

  if (presentation === 'inline') return body;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={onRequestClose}>
      <GestureHandlerRootView style={styles.fill}>{body}</GestureHandlerRootView>
    </Modal>
  );
}

function CloseButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => [styles.close, pressed && styles.pressed]}
    >
      <X size={22} color={colors.ink} strokeWidth={1.5} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  scrim: {
    backgroundColor: SCRIM_COLOR,
  },
  anchor: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  sheet: {
    backgroundColor: colors.cream,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingTop: 12,
    paddingHorizontal: 24,
    overflow: 'hidden',
  },
  // A taller hit area than the 5pt bar, so the drag is easy to start.
  grabberArea: {
    alignItems: 'center',
    marginTop: -12,
    paddingTop: 12,
    // 10 more below the bar, taken back by the margin, so the header keeps
    // its 18 / 10 spacing (and Close its full target) while the drag starts
    // from a ~27pt band.
    paddingBottom: 10,
    marginBottom: -10,
    marginHorizontal: -24,
    zIndex: 1,
  },
  grabber: {
    width: 36,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.muteOnDark,
  },
  titleRow: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  titleWrap: {
    flex: 1,
  },
  closeOnlyRow: {
    marginTop: 10,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.oat,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
});
