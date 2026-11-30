import { ClipboardPasteButton, type PasteEventPayload } from 'expo-clipboard';
import { Link } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, radii, spacing } from '../../theme';
import { Text } from '../Text';

export interface ClipboardBannerProps {
  /** Called with whatever text the system paste button hands back. */
  onPaste: (text: string) => void;
  onDismiss?: () => void;
}

/**
 * "There's a link on your clipboard" prompt for the Import sheet.
 *
 * The paste action is the system UIPasteControl, not our own button: it is
 * the only way to read the clipboard without iOS asking permission, because
 * the user's tap on it is the permission. The banner can't show the URL in
 * advance for the same reason (that would be a read).
 */
export function ClipboardBanner({ onPaste, onDismiss }: ClipboardBannerProps) {
  const handlePaste = (data: PasteEventPayload) => {
    if (data.type === 'text' && data.text) onPaste(data.text);
  };

  return (
    <View style={styles.banner}>
      <Link size={20} color={colors.oliveDark} strokeWidth={1.5} />

      <View style={styles.textStack}>
        <Text role="body" style={styles.title}>
          Link on your clipboard
        </Text>
        <Text role="caption" numberOfLines={1}>
          Paste it to import.
        </Text>
      </View>

      <View style={styles.actions}>
        <ClipboardPasteButton
          onPress={handlePaste}
          acceptedContentTypes={['url', 'plain-text']}
          displayMode="labelOnly"
          cornerStyle="capsule"
          backgroundColor={colors.terracotta}
          foregroundColor={colors.white}
          style={styles.pasteButton}
        />
        {onDismiss && (
          <Pressable
            onPress={onDismiss}
            accessibilityRole="button"
            accessibilityLabel="Dismiss link banner"
            hitSlop={8}
            style={styles.dismissBtn}
          >
            <Text role="caption" color="oliveDark">✕</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: colors.oat,
    borderRadius: radii.md,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    // Terracotta border at 20% opacity to draw the eye
    borderWidth: 1,
    borderColor: 'rgba(138, 58, 30, 0.20)',
  },
  textStack: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 0,
  },
  // UIPasteControl sizes its label to the frame it is given.
  pasteButton: {
    width: 88,
    height: 36,
  },
  dismissBtn: {
    padding: spacing.xs,
  },
});
