import { useNavigation } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../components/Button';
import { Input } from '../../components/Input';
import { Text } from '../../components/Text';
import { getDisplayName, setDisplayName } from '../../data/preferences';
import { MAX_DISPLAY_NAME_LENGTH, normalizeDisplayName } from '../../lib/greeting';
import { colors, spacing } from '../../theme';
import { PreferenceEditHeader } from './PreferenceEditHeader';

export function DisplayNameScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    getDisplayName()
      .then((name) => setValue(name ?? ''))
      .catch((e) => console.error('[prefs] display name read failed', e));
  }, []);

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setFailed(false);
    try {
      // Blank is allowed: it clears the name, and Home goes back to a plain greeting.
      await setDisplayName(normalizeDisplayName(value));
      navigation.goBack();
    } catch (e) {
      console.error('[prefs] display name save failed', e);
      setFailed(true);
      setSaving(false);
    }
  };

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: insets.top + spacing.base, paddingBottom: insets.bottom + spacing.xxl },
        ]}
      >
        <PreferenceEditHeader title="Your name" />
        <View style={{ height: spacing.xl }} />
        <View style={styles.paddingH}>
          <Text role="body" style={styles.questionLabel}>What should we call you?</Text>
          <View style={{ height: spacing.sm }} />
          <Input
            value={value}
            onChangeText={setValue}
            placeholder="First name"
            autoFocus
            maxLength={MAX_DISPLAY_NAME_LENGTH}
            autoCapitalize="words"
            autoCorrect={false}
            textContentType="givenName"
            returnKeyType="done"
            onSubmitEditing={handleSave}
            accessibilityLabel="Your first name"
          />
          <View style={{ height: spacing.sm }} />
          <Text role="caption" color="oliveDark">
            Used in your Home greeting. It stays on this iPhone. Leave it blank to remove it.
          </Text>
          {failed && (
            <>
              <View style={{ height: spacing.sm }} />
              <Text role="caption" color="terracotta">
                Couldn&apos;t save your name. Please try again.
              </Text>
            </>
          )}
          <View style={{ height: spacing.xl }} />
          <Button variant="primary" label="Save" onPress={handleSave} disabled={saving} />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.cream,
  },
  scrollContent: {
    paddingHorizontal: 0,
  },
  paddingH: {
    paddingHorizontal: spacing.lg,
  },
  questionLabel: {
    fontWeight: '600',
  },
});
