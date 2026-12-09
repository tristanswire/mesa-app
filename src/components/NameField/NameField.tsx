import React, { forwardRef } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { MAX_DISPLAY_NAME_LENGTH } from '../../lib/greeting';
import { colors, typography } from '../../theme';
import { Text } from '../Text';

export interface NameFieldProps {
  value: string;
  onChangeText: (text: string) => void;
  /** The Mute 14 line under the field. */
  helper: string;
  /** Space above "FIRST NAME" (24 in Edit name, 32 in Onboarding). */
  topSpacing?: number;
  onSubmitEditing?: () => void;
  returnKeyType?: 'done' | 'go';
  autoFocus?: boolean;
}

/**
 * The first-name field shared by Edit name and Onboarding: "FIRST NAME"
 * (11/600 caps Mute), the field 8 below (56 tall, radius 16, white, 1.5 Ink
 * border, padding 0 16, 17 Ink; given-name autofill, words capitalized), and
 * a 14 Mute helper 12 below.
 */
export const NameField = forwardRef<TextInput, NameFieldProps>(function NameField(
  { value, onChangeText, helper, topSpacing = 24, onSubmitEditing, returnKeyType = 'done', autoFocus },
  ref,
) {
  return (
    <View style={{ marginTop: topSpacing }}>
      <Text role="controlLabel">First name</Text>
      <TextInput
        ref={ref}
        value={value}
        onChangeText={onChangeText}
        autoCapitalize="words"
        autoCorrect={false}
        autoComplete="given-name"
        textContentType="givenName"
        maxLength={MAX_DISPLAY_NAME_LENGTH}
        returnKeyType={returnKeyType}
        onSubmitEditing={onSubmitEditing}
        autoFocus={autoFocus}
        accessibilityLabel="First name"
        accessibilityHint={helper}
        style={styles.field}
      />
      <Text role="helper" style={styles.helper}>
        {helper}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  field: {
    marginTop: 8,
    minHeight: 56,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    paddingHorizontal: 16,
    paddingVertical: 0,
    fontFamily: typography.fieldText.fontFamily,
    fontSize: typography.fieldText.fontSize,
    color: colors.ink,
  },
  helper: {
    marginTop: 12,
  },
});
