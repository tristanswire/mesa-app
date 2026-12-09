import type { ColorToken } from './colors';

export interface TypographyStyle {
  fontFamily: string;
  fontSize: number;
  fontWeight: '400' | '500' | '600' | '700';
  lineHeight?: number;
  letterSpacing?: number;
  color: ColorToken;
  textTransform?: 'uppercase' | 'lowercase' | 'capitalize' | 'none';
}

export type TypographyRole =
  | 'display'
  | 'headline'
  | 'sectionLabel'
  | 'body'
  | 'caption'
  | 'cookModeBody'
  | 'cookModeStepNumber'
  | 'cookModeIngredientChip'
  | 'cookStep'
  | 'cookChipAmount'
  | 'cookTopLabel'
  | 'cookCounter'
  | 'cookRecipeLabel'
  | 'cookCardBody'
  | 'cookButton'
  | 'cookTextSizeButton';

/**
 * Font family strings match @expo-google-fonts/inter export names.
 * Pass strokeWidth={1.5} when using Lucide icons (V2 spec default).
 */
const Inter = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semiBold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

export const typography: Record<TypographyRole, TypographyStyle> = {
  /** Hero text — recipe titles, screen headers */
  display: {
    fontFamily: Inter.semiBold,
    fontSize: 32,
    fontWeight: '600',
    letterSpacing: -1,
    color: 'ink',
  },
  /** Section and card headers */
  headline: {
    fontFamily: Inter.semiBold,
    fontSize: 24,
    fontWeight: '600',
    color: 'ink',
  },
  /** Allcaps category labels — mute (AA on Cream/Oat; Clay fails contrast there) */
  sectionLabel: {
    fontFamily: Inter.semiBold,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 2,
    color: 'mute',
    textTransform: 'uppercase',
  },
  /** Standard reading text */
  body: {
    fontFamily: Inter.regular,
    fontSize: 16,
    fontWeight: '400',
    lineHeight: 26, // 1.6 × 16
    color: 'ink',
  },
  /** Supporting metadata, timestamps */
  caption: {
    fontFamily: Inter.regular,
    fontSize: 13,
    fontWeight: '400',
    color: 'mute',
  },
  /** Cook Mode step instructions — glanceable from across the kitchen */
  cookModeBody: {
    fontFamily: Inter.medium,
    fontSize: 20,
    fontWeight: '500',
    lineHeight: 30, // 1.5 × 20 — research floor for arm's-length kitchen reading
    color: 'cream',
  },
  /** Cook Mode step counter — oversized for at-a-glance progress; muteOnDark on ink (10.05:1) */
  cookModeStepNumber: {
    fontFamily: Inter.bold,
    fontSize: 48,
    fontWeight: '700',
    color: 'muteOnDark',
  },
  /** Cook Mode ingredient chips on ink surface */
  cookModeIngredientChip: {
    fontFamily: Inter.bold,
    fontSize: 15,
    fontWeight: '700',
    color: 'oat',
  },
  // ── Cook Mode (Dec 9 design). Sizes that depend on the Aa setting and
  // Dynamic Type (cookStep, cookChipAmount) are set at render time; the roles
  // carry the family, weight and tracking. ────────────────────────────────
  /** Step text, ingredient names and timer text: 500, line-height 1.5, tracking -0.01em. Size 24/28/32. */
  cookStep: {
    fontFamily: Inter.medium,
    fontSize: 24,
    fontWeight: '500',
    lineHeight: 36,
    letterSpacing: -0.24,
    color: 'cream',
  },
  /** The amount inside an ingredient chip: 600, same size as the step. */
  cookChipAmount: {
    fontFamily: Inter.semiBold,
    fontSize: 24,
    fontWeight: '600',
    lineHeight: 36,
    letterSpacing: -0.24,
    color: 'clay',
  },
  /** "Exit" in the top row. */
  cookTopLabel: {
    fontFamily: Inter.semiBold,
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 20,
    color: 'muteOnDark',
  },
  /** "Step n of total". */
  cookCounter: {
    fontFamily: Inter.semiBold,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 18,
    color: 'muteOnDark',
  },
  /** Recipe title above the step: caps 12/600, tracking 0.16em. */
  cookRecipeLabel: {
    fontFamily: Inter.semiBold,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    letterSpacing: 1.92,
    color: 'clay',
    textTransform: 'uppercase',
  },
  /** NEXT and YOU'LL NEED card text: 16, line-height 1.4. */
  cookCardBody: {
    fontFamily: Inter.regular,
    fontSize: 16,
    fontWeight: '400',
    lineHeight: 22,
    color: 'muteOnDark',
  },
  /** The Next / Finish label. */
  cookButton: {
    fontFamily: Inter.semiBold,
    fontSize: 17,
    fontWeight: '600',
    lineHeight: 22,
    color: 'cream',
  },
  /** "Aa" on the text-size button. */
  cookTextSizeButton: {
    fontFamily: Inter.bold,
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 18,
    color: 'cream',
  },
} as const;
