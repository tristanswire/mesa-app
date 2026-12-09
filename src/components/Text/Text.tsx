/**
 * Mesa Text primitive — all text in the app should use this component,
 * never raw <Text> from React Native. This enforces the token-driven type system.
 */
import React from 'react';
import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';
import { colors, typography } from '../../theme';
import type { ColorToken, TypographyRole } from '../../theme';

export interface TextProps {
  role: TypographyRole;
  color?: ColorToken;
  align?: 'left' | 'center' | 'right';
  numberOfLines?: number;
  style?: TextStyle;
  // Caps how far iOS Dynamic Type can scale this text on top of its base size.
  // Lets a large base size and the largest accessibility setting not compound
  // into a layout-breaking size. Undefined = RN default (uncapped).
  maxFontSizeMultiplier?: number;
  // false turns off Dynamic Type for this text, for callers that apply the
  // system font scale themselves (Cook Mode's step text, which must never go
  // below the chosen size). Undefined = RN default (scales).
  allowFontScaling?: boolean;
  onTextLayout?: RNTextProps['onTextLayout'];
  // e.g. 'header' for a screen's headline, so VoiceOver's rotor finds it.
  accessibilityRole?: RNTextProps['accessibilityRole'];
  // Shrinks text to fit its width and numberOfLines (Post-Cook's "Nice
  // work.", Onboarding's two-line "Just the / recipe.").
  adjustsFontSizeToFit?: boolean;
  /** With adjustsFontSizeToFit: the smallest scale it may shrink to. */
  minimumFontScale?: number;
  /** Read by VoiceOver in place of the text ("Step 1 of 3" for "01 / 03"). */
  accessibilityLabel?: string;
  children: React.ReactNode;
}

export function Text({
  role,
  color,
  align,
  numberOfLines,
  style,
  maxFontSizeMultiplier,
  allowFontScaling,
  onTextLayout,
  accessibilityRole,
  adjustsFontSizeToFit,
  minimumFontScale,
  accessibilityLabel,
  children,
}: TextProps) {
  const spec = typography[role];
  const resolvedColor = colors[color ?? spec.color];

  return (
    <RNText
      numberOfLines={numberOfLines}
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      allowFontScaling={allowFontScaling}
      onTextLayout={onTextLayout}
      accessibilityRole={accessibilityRole}
      adjustsFontSizeToFit={adjustsFontSizeToFit}
      minimumFontScale={minimumFontScale}
      accessibilityLabel={accessibilityLabel}
      style={[
        {
          fontFamily: spec.fontFamily,
          fontSize: spec.fontSize,
          fontWeight: spec.fontWeight,
          lineHeight: spec.lineHeight,
          letterSpacing: spec.letterSpacing,
          color: resolvedColor,
          textTransform: spec.textTransform,
          textAlign: align,
        },
        style,
      ]}
    >
      {children}
    </RNText>
  );
}
