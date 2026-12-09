import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../components/Text';
import type { OnboardingStackParamList } from '../../navigation/types';
import { colors } from '../../theme';
import { OnboardingFrame, RiseIn } from './OnboardingFrame';

type Nav = NativeStackNavigationProp<OnboardingStackParamList>;

const PROMISES = ['No ads', 'No life stories', 'No account needed'];

/** Onboarding 1 of 3: "Just the recipe." */
export function OnboardingWelcomeScreen() {
  const navigation = useNavigation<Nav>();

  return (
    <OnboardingFrame step={1} action="Get started" onAction={() => navigation.navigate('Amounts')}>
      <RiseIn style={styles.headline}>
        {/* Two lines by design; shrinks to fit a narrow screen or large type
            rather than breaking a word. */}
        <Text
          role="introHero"
          accessibilityRole="header"
          numberOfLines={2}
          adjustsFontSizeToFit
          minimumFontScale={0.3}
          maxFontSizeMultiplier={1.5}
        >
          {'Just the\nrecipe.'}
        </Text>
      </RiseIn>

      <Text role="introBody" style={styles.body}>
        Mesa turns any recipe into clean steps, with the amounts right where you need them.
      </Text>

      <View style={styles.rows}>
        {PROMISES.map((line, i) => (
          <View key={line} style={[styles.row, i === PROMISES.length - 1 && styles.rowLast]}>
            <Text role="introRow">{line}</Text>
          </View>
        ))}
      </View>
    </OnboardingFrame>
  );
}

const styles = StyleSheet.create({
  headline: {
    marginTop: 72,
  },
  body: {
    marginTop: 18,
  },
  rows: {
    marginTop: 36,
  },
  row: {
    minHeight: 64,
    paddingVertical: 10,
    justifyContent: 'center',
    borderTopWidth: 1.5,
    borderTopColor: colors.ink,
  },
  rowLast: {
    borderBottomWidth: 1.5,
    borderBottomColor: colors.ink,
  },
});
