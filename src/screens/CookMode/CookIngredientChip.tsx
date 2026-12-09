import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../components/Text';
import { fitChip, type CookStepType } from '../../lib/cookTextSize';
import { splitLeadingAmount } from '../../lib/units';
import type { CookPalette } from '../../theme';

export type CookIngredientChipProps = {
  /** The already scaled and converted display string ("30 ml olive oil"). */
  label: string;
  colors: CookPalette['chip'];
  /** The step text's type: the chip matches it. */
  type: CookStepType;
  /** Width of the step's text column; 0 until it has been laid out. */
  availableWidth: number;
};

const PAD_H = 8;
// The chip's text line is 4 shorter than the step's and the chip has 2 above
// and below, so a chip row is exactly a step-text row and chips on
// consecutive lines don't touch.
const MARGIN_V = 2;

/**
 * An ingredient inside a Cook Mode step sentence: a tinted chip, amount at 600
 * in the accent color, name at the step weight. One flex item in the step's
 * wrapping row, so it moves to the next line whole and doesn't break across
 * lines.
 *
 * A chip wider than the line shrinks to fit, to 85% of the step size at most;
 * past that it stays at 85% and its text wraps inside the chip (lib/cookTextSize
 * `fitChip`). iOS's own shrink-to-fit can't do this (it ignores a minimum scale
 * on the new architecture), so the chip measures its one-line width with a
 * hidden copy and picks its size itself. It stays invisible for the frame that
 * takes, so it never shows at the wrong size.
 */
export function CookIngredientChip({ label, colors, type, availableWidth }: CookIngredientChipProps) {
  const { amount, name } = splitLeadingAmount(label);
  const measureKey = `${label}|${type.fontSize}|${type.letterSpacing}`;
  const [measured, setMeasured] = useState<{ key: string; width: number } | null>(null);
  const naturalWidth = measured?.key === measureKey ? measured.width : null;
  const ready = label === '' || (naturalWidth !== null && availableWidth > 0);

  const fit = fitChip(naturalWidth ?? 0, availableWidth - PAD_H * 2);
  const fontSize = Math.round(type.fontSize * fit.scale * 10) / 10;
  const sized = {
    fontSize,
    lineHeight: Math.round(fontSize * 1.5) - MARGIN_V * 2,
    letterSpacing: Math.round(type.letterSpacing * fit.scale * 100) / 100,
  };
  const fullSize = {
    fontSize: type.fontSize,
    lineHeight: type.lineHeight - MARGIN_V * 2,
    letterSpacing: type.letterSpacing,
  };

  const spans = (size: typeof sized) => (
    <>
      {amount ? (
        <Text role="cookChipAmount" color={colors.amount} style={size} allowFontScaling={false}>
          {name ? `${amount} ` : amount}
        </Text>
      ) : null}
      {name}
    </>
  );

  return (
    <View style={[styles.chip, { backgroundColor: colors.background }, !ready && styles.hidden]}>
      <Text
        role="cookStep"
        color={colors.name}
        style={sized}
        allowFontScaling={false}
        numberOfLines={fit.mode === 'wraps' ? undefined : 1}
      >
        {spans(sized)}
      </Text>

      {/* One-line, full-size copy, laid out wide so it never wraps: its line
          width is the chip's natural width. Only rendered until measured. */}
      {label !== '' && naturalWidth === null ? (
        <View
          style={styles.measure}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Text
            role="cookStep"
            color={colors.name}
            style={fullSize}
            allowFontScaling={false}
            numberOfLines={1}
            onTextLayout={(e) => {
              const width = Math.max(0, ...e.nativeEvent.lines.map((line) => line.width));
              setMeasured({ key: measureKey, width });
            }}
          >
            {spans(fullSize)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    borderRadius: 10,
    paddingHorizontal: PAD_H,
    marginVertical: MARGIN_V,
    maxWidth: '100%',
    flexShrink: 1,
  },
  hidden: {
    opacity: 0,
  },
  measure: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 4000,
    opacity: 0,
  },
});
