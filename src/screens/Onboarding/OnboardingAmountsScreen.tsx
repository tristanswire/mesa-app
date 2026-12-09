import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ChevronUp } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../components/Text';
import type { OnboardingStackParamList } from '../../navigation/types';
import { colors, withAlpha } from '../../theme';
import { OnboardingFrame, RiseIn } from './OnboardingFrame';

type Nav = NativeStackNavigationProp<OnboardingStackParamList>;

// The Mesa card's 22pt sentence grows with Dynamic Type up to this scale, so
// its one-piece chip still fits the card on an iPhone SE.
const MESA_CARD_MAX_SCALE = 1.6;

/** The Mesa card's sentence, word by word, with the chip in its place. */
const BEFORE_CHIP = ['Add'];
const AFTER_CHIP = ['and', 'cook', 'until', 'fragrant.'];

/** Onboarding 2 of 3: the same step on a recipe site and in Mesa. Static. */
export function OnboardingAmountsScreen() {
  const navigation = useNavigation<Nav>();

  return (
    <OnboardingFrame step={2} action="Next" onAction={() => navigation.navigate('Name')}>
      <RiseIn style={styles.headline}>
        <Text role="prepHeadline" accessibilityRole="header">
          Amounts live in the steps.
        </Text>
      </RiseIn>
      <Text role="introBody" style={styles.body}>
        No more scrolling back up mid-cook to check how much.
      </Text>

      {/* Before: a recipe site's step, with the amount somewhere far above. */}
      <View
        style={styles.beforeCard}
        accessible
        accessibilityLabel="A recipe site: Add the garlic and cook until fragrant. How much garlic? Scroll up to find out."
      >
        <Text role="controlLabel">A recipe site</Text>
        <Text role="demoText" style={styles.cardText}>
          Add the garlic and cook until fragrant.
        </Text>
        <View style={styles.scrollHint}>
          <ChevronUp size={14} color={colors.mute} strokeWidth={1.5} />
          <Text role="caption" style={styles.shrink}>
            How much garlic? Scroll up to find out.
          </Text>
        </View>
      </View>

      {/* Mesa: the amount sits inside the sentence, in a chip that never breaks. */}
      <View
        style={styles.mesaCard}
        accessible
        accessibilityLabel="Mesa: Add 3 cloves garlic and cook until fragrant."
      >
        <Text role="controlLabel" color="clay">
          Mesa
        </Text>
        <View style={styles.sentence}>
          {BEFORE_CHIP.map((word) => (
            <Text
              key={word}
              role="demoMesaText"
              maxFontSizeMultiplier={MESA_CARD_MAX_SCALE}
              style={styles.word}
            >
              {word}
            </Text>
          ))}
          <View style={styles.chip}>
            {/* Never breaks inside: at large text it shrinks to fit the
                card instead of wrapping or cutting off. */}
            <Text
              role="demoMesaText"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.5}
              maxFontSizeMultiplier={MESA_CARD_MAX_SCALE}
            >
              <Text role="demoChipAmount">3 cloves</Text> garlic
            </Text>
          </View>
          {AFTER_CHIP.map((word) => (
            <Text
              key={word}
              role="demoMesaText"
              maxFontSizeMultiplier={MESA_CARD_MAX_SCALE}
              style={styles.word}
            >
              {word}
            </Text>
          ))}
        </View>
      </View>
    </OnboardingFrame>
  );
}

const styles = StyleSheet.create({
  headline: {
    marginTop: 28,
  },
  body: {
    marginTop: 14,
  },
  beforeCard: {
    marginTop: 28,
    backgroundColor: colors.white,
    borderRadius: 22,
    paddingVertical: 18,
    paddingHorizontal: 20,
  },
  cardText: {
    marginTop: 8,
  },
  scrollHint: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  shrink: {
    flexShrink: 1,
  },
  mesaCard: {
    marginTop: 12,
    backgroundColor: colors.ink,
    borderRadius: 22,
    paddingVertical: 18,
    paddingHorizontal: 20,
  },
  sentence: {
    marginTop: 8,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 6,
  },
  word: {
    flexShrink: 0,
  },
  chip: {
    backgroundColor: withAlpha(colors.cream, 0.1),
    borderRadius: 8,
    paddingHorizontal: 6,
    flexShrink: 0,
    // Bounded by the card, so the chip's text can shrink to fit it.
    maxWidth: '100%',
  },
});
