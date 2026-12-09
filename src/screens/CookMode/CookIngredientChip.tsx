import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../components/Text';
import { splitLeadingAmount } from '../../lib/units';
import type { ColorToken } from '../../theme';
import { COOK_STEP_BASE_SIZE, COOK_TEXT_MAX_FONT_MULTIPLIER } from './textSize';

export type CookChipColors = {
  background: string;
  amount: ColorToken;
  name: ColorToken;
};

type Props = {
  /** The already scaled and converted display string ("30 ml olive oil"). */
  label: string;
  colors: CookChipColors;
};

// The chip keeps the default step size (28) whatever the M/L/XL setting, as the
// chips always have: only the instruction text follows the text-size setting.
const CHIP_LINE_HEIGHT = 34;
// Rows of step text are 38 tall at M (28 × 1.34); 34 + 2 × 2 keeps a chip row
// the same height and leaves a gap between chips on consecutive lines.
const CHIP_MARGIN_V = 2;

/**
 * An ingredient inside a Cook Mode step sentence: a tinted chip, amount in the
 * accent color at 700, name at the step weight. One flex item in the step's
 * wrapping row, so it moves to the next line whole and never breaks across
 * lines. A chip wider than the whole line (common at 28pt: "1 1/2 cups
 * all-purpose flour", or anything at large Dynamic Type) stays on one line
 * and shrinks its text to fit, rather than wrapping or clipping. Chips that
 * fit keep the full size. There is no useful floor: iOS's new-architecture
 * text layout ignores minimumFontScale and allows down to 4pt. The importer
 * keeps chip text to about 25 characters, which shrinks to about 23pt at most.
 */
export function CookIngredientChip({ label, colors }: Props) {
  const { amount, name } = splitLeadingAmount(label);
  return (
    <View style={[styles.chip, { backgroundColor: colors.background }]}>
      <Text
        role="cookModeBody"
        color={colors.name}
        style={styles.name}
        maxFontSizeMultiplier={COOK_TEXT_MAX_FONT_MULTIPLIER}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {amount ? (
          <Text role="cookModeBody" color={colors.amount} style={styles.amount}>
            {name ? `${amount} ` : amount}
          </Text>
        ) : null}
        {name}
      </Text>
    </View>
  );
}

// The Text primitive applies its role's size to nested spans too, so both
// spans carry the full type spec.
const chipType = {
  fontSize: COOK_STEP_BASE_SIZE,
  lineHeight: CHIP_LINE_HEIGHT,
  letterSpacing: COOK_STEP_BASE_SIZE * -0.02,
} as const;

const styles = StyleSheet.create({
  chip: {
    borderRadius: 10,
    paddingHorizontal: 8,
    marginVertical: CHIP_MARGIN_V,
    maxWidth: '100%',
    flexShrink: 1,
  },
  name: {
    ...chipType,
    fontFamily: 'Inter_600SemiBold',
    fontWeight: '600',
  },
  amount: {
    ...chipType,
    fontFamily: 'Inter_700Bold',
    fontWeight: '700',
  },
});
