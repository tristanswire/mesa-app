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
  | 'cookModeIngredientChip';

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
} as const;
