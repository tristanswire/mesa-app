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
  | 'cookTextSizeButton'
  | 'flowLabel'
  | 'detailTitle'
  | 'detailMeta'
  | 'controlLabel'
  | 'segment'
  | 'segmentActive'
  | 'sectionTitle'
  | 'countLabel'
  | 'ingredientName'
  | 'ingredientAmount'
  | 'prepHeadline'
  | 'statusLine'
  | 'prepTask'
  | 'prepTaskAmount'
  | 'badge'
  | 'actionButton'
  | 'postHeadline'
  | 'postRecipeName'
  | 'notes'
  | 'barTitle'
  | 'screenTitle'
  | 'sheetTitle'
  | 'listLabel'
  | 'listTitle'
  | 'emptyTitle'
  | 'helper'
  | 'pillLabel'
  | 'linkButton'
  | 'sheetBody'
  | 'counter'
  | 'wordmark'
  | 'rowLabel'
  | 'rowValue'
  | 'fieldText'
  | 'introHero'
  | 'introBody'
  | 'introRow'
  | 'demoText'
  | 'demoMesaText'
  | 'demoChipAmount';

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
  // ── Cooking flow (Recipe Detail, Prep Mode, Post-Cook) ──────────────
  /** Caps label above a title: meal type, recipe name, "COOKED TONIGHT". 12/600, 0.16em. */
  flowLabel: {
    fontFamily: Inter.semiBold,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    letterSpacing: 1.92,
    color: 'terracotta',
    textTransform: 'uppercase',
  },
  /** Recipe Detail title: 36/700, −0.045em, line-height 1.02. */
  detailTitle: {
    fontFamily: Inter.bold,
    fontSize: 36,
    fontWeight: '700',
    lineHeight: 37,
    letterSpacing: -1.62,
    color: 'ink',
  },
  /** Recipe Detail meta row: 15/500. */
  detailMeta: {
    fontFamily: Inter.medium,
    fontSize: 15,
    fontWeight: '500',
    lineHeight: 20,
    color: 'ink',
  },
  /** "SERVINGS", "UNITS": 11/600 caps. */
  controlLabel: {
    fontFamily: Inter.semiBold,
    fontSize: 11,
    fontWeight: '600',
    lineHeight: 14,
    letterSpacing: 0.88,
    color: 'mute',
    textTransform: 'uppercase',
  },
  /** Segmented control, inactive segment: 15/500 Mute. */
  segment: {
    fontFamily: Inter.medium,
    fontSize: 15,
    fontWeight: '500',
    lineHeight: 20,
    color: 'mute',
  },
  /** Segmented control, active segment: 15/600 Ink. */
  segmentActive: {
    fontFamily: Inter.semiBold,
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
    color: 'ink',
  },
  /** "Ingredients": 20/700, −0.03em. */
  sectionTitle: {
    fontFamily: Inter.bold,
    fontSize: 20,
    fontWeight: '700',
    lineHeight: 26,
    letterSpacing: -0.6,
    color: 'ink',
  },
  /** "{checked} of {total}": 14 Mute. */
  countLabel: {
    fontFamily: Inter.regular,
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 18,
    color: 'mute',
  },
  /** Ingredient row name: 16/400. */
  ingredientName: {
    fontFamily: Inter.regular,
    fontSize: 16,
    fontWeight: '400',
    lineHeight: 22,
    color: 'ink',
  },
  /** Ingredient row amount, nested in ingredientName: 16/700. */
  ingredientAmount: {
    fontFamily: Inter.bold,
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 22,
    color: 'ink',
  },
  /** "Prep first.": 44/700, −0.045em, line-height 1. */
  prepHeadline: {
    fontFamily: Inter.bold,
    fontSize: 44,
    fontWeight: '700',
    lineHeight: 44,
    letterSpacing: -1.98,
    color: 'ink',
  },
  /** Prep status line and Post-Cook prompt: 15 Mute. */
  statusLine: {
    fontFamily: Inter.regular,
    fontSize: 15,
    fontWeight: '400',
    lineHeight: 20,
    color: 'mute',
  },
  /** Prep task: 17/500, line-height 1.35. */
  prepTask: {
    fontFamily: Inter.medium,
    fontSize: 17,
    fontWeight: '500',
    lineHeight: 23,
    color: 'ink',
  },
  /** Ingredient amount inside a prep task: 17/700. */
  prepTaskAmount: {
    fontFamily: Inter.bold,
    fontSize: 17,
    fontWeight: '700',
    lineHeight: 23,
    color: 'ink',
  },
  /** Prep wait badge: 13/600. */
  badge: {
    fontFamily: Inter.semiBold,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 16,
    color: 'ink',
  },
  /** BottomActionBar button label: 17/600 Cream. */
  actionButton: {
    fontFamily: Inter.semiBold,
    fontSize: 17,
    fontWeight: '600',
    lineHeight: 22,
    color: 'cream',
  },
  /** "Nice work.": 64/700, −0.05em. */
  postHeadline: {
    fontFamily: Inter.bold,
    fontSize: 64,
    fontWeight: '700',
    lineHeight: 70,
    letterSpacing: -3.2,
    color: 'ink',
  },
  /** Recipe name under the Post-Cook headline: 17 Mute. */
  postRecipeName: {
    fontFamily: Inter.regular,
    fontSize: 17,
    fontWeight: '400',
    lineHeight: 22,
    color: 'mute',
  },
  /** Post-Cook notes: 16 Ink, line-height 1.4. */
  notes: {
    fontFamily: Inter.regular,
    fontSize: 16,
    fontWeight: '400',
    lineHeight: 22,
    color: 'ink',
  },
  /** Recipe Detail's compact bar title, once the photo has scrolled away: 16/600. */
  barTitle: {
    fontFamily: Inter.semiBold,
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 20,
    color: 'ink',
  },
  // ── Getting recipes in (Recipes list, Import, BottomSheet) ───────────
  /** "Recipes": 44/700, −0.045em. */
  screenTitle: {
    fontFamily: Inter.bold,
    fontSize: 44,
    fontWeight: '700',
    lineHeight: 48,
    letterSpacing: -1.98,
    color: 'ink',
  },
  /** BottomSheet title, Import's "Reading the recipe." and "No recipe found.": 32/700, −0.045em. */
  sheetTitle: {
    fontFamily: Inter.bold,
    fontSize: 32,
    fontWeight: '700',
    lineHeight: 36,
    letterSpacing: -1.44,
    color: 'ink',
  },
  /** "RECENTLY ADDED", "{n} RESULTS": 12/600 caps Mute. */
  listLabel: {
    fontFamily: Inter.semiBold,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    letterSpacing: 1.2,
    color: 'mute',
    textTransform: 'uppercase',
  },
  /** Recipe row and Import photo-row title: 18/600, −0.02em. */
  listTitle: {
    fontFamily: Inter.semiBold,
    fontSize: 18,
    fontWeight: '600',
    lineHeight: 23,
    letterSpacing: -0.36,
    color: 'ink',
  },
  /** "No recipes yet.": 20/600. */
  emptyTitle: {
    fontFamily: Inter.semiBold,
    fontSize: 20,
    fontWeight: '600',
    lineHeight: 26,
    color: 'ink',
  },
  /** Import helper lines: 14 Mute, line-height 1.45. */
  helper: {
    fontFamily: Inter.regular,
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
    color: 'mute',
  },
  /** Oat pill buttons ("Use a photo", "Type it in"): 15/600 Ink. */
  pillLabel: {
    fontFamily: Inter.semiBold,
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
    color: 'ink',
  },
  /** Underlined text button ("Cancel import"): 16/600 Ink. */
  linkButton: {
    fontFamily: Inter.semiBold,
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 22,
    color: 'ink',
  },
  /** Sheet body copy (Import error): 15 Mute, line-height 1.45. */
  sheetBody: {
    fontFamily: Inter.regular,
    fontSize: 15,
    fontWeight: '400',
    lineHeight: 22,
    color: 'mute',
  },
  /** Small Mute counter (Type mode near the character limit): 12. */
  counter: {
    fontFamily: Inter.regular,
    fontSize: 12,
    fontWeight: '400',
    lineHeight: 16,
    color: 'mute',
  },
  // ── Round C: Profile, Edit name, Onboarding ─────────────────────────
  /** "mesa" wordmark (Onboarding top row): 20/700, −0.03em. */
  wordmark: {
    fontFamily: Inter.bold,
    fontSize: 20,
    fontWeight: '700',
    lineHeight: 24,
    letterSpacing: -0.6,
    color: 'ink',
  },
  /** SettingsRow label: 17/500 Ink. */
  rowLabel: {
    fontFamily: Inter.medium,
    fontSize: 17,
    fontWeight: '500',
    lineHeight: 22,
    color: 'ink',
  },
  /** SettingsRow value: 17 Mute. */
  rowValue: {
    fontFamily: Inter.regular,
    fontSize: 17,
    fontWeight: '400',
    lineHeight: 22,
    color: 'mute',
  },
  /** First-name field text: 17 Ink. */
  fieldText: {
    fontFamily: Inter.regular,
    fontSize: 17,
    fontWeight: '400',
    lineHeight: 22,
    color: 'ink',
  },
  /** Onboarding Welcome headline: 72/700, −0.05em, line-height 0.98. */
  introHero: {
    fontFamily: Inter.bold,
    fontSize: 72,
    fontWeight: '700',
    lineHeight: 71,
    letterSpacing: -3.6,
    color: 'ink',
  },
  /** Onboarding body: 17 Mute, line-height 1.45. */
  introBody: {
    fontFamily: Inter.regular,
    fontSize: 17,
    fontWeight: '400',
    lineHeight: 25,
    color: 'mute',
  },
  /** Welcome rows ("No ads"): 24/700, −0.035em. */
  introRow: {
    fontFamily: Inter.bold,
    fontSize: 24,
    fontWeight: '700',
    lineHeight: 30,
    letterSpacing: -0.84,
    color: 'ink',
  },
  /** Onboarding "A RECIPE SITE" card text: 18/500 Ink, line-height 1.4. */
  demoText: {
    fontFamily: Inter.medium,
    fontSize: 18,
    fontWeight: '500',
    lineHeight: 25,
    color: 'ink',
  },
  /** Onboarding Mesa card text: 22/600 Cream, line-height 1.4. */
  demoMesaText: {
    fontFamily: Inter.semiBold,
    fontSize: 22,
    fontWeight: '600',
    lineHeight: 31,
    color: 'cream',
  },
  /** The amount inside the Mesa card's chip: 22/700 Clay (6.13:1 on Ink). */
  demoChipAmount: {
    fontFamily: Inter.bold,
    fontSize: 22,
    fontWeight: '700',
    lineHeight: 31,
    color: 'clay',
  },
} as const;
