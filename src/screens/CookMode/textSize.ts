import AsyncStorage from '@react-native-async-storage/async-storage';

// Cook Mode's in-app step-text scale. Separate from iOS Dynamic Type (which
// stays enabled app-wide) — this is an additional Cook-Mode-only override on the
// step INSTRUCTION text. Ingredient and timer chips do NOT scale with it.
export type CookTextSize = 'M' | 'L' | 'XL';

export const COOK_TEXT_SIZE_ORDER: CookTextSize[] = ['M', 'L', 'XL'];

export const COOK_TEXT_SIZE_LABELS: Record<CookTextSize, string> = {
  M: 'Medium',
  L: 'Large',
  XL: 'Extra Large',
};

export type CookTextScale = {
  fontSize: number;
  lineHeight: number;
  letterSpacing: number;
  columnGap: number;
};

/** Step text at the default size (M): 28/600, line-height 1.34, tracking -0.02em. */
export const COOK_STEP_BASE_SIZE = 28;
const LINE_HEIGHT_RATIO = 1.34;
const TRACKING_EM = -0.02;

function stepScale(fontSize: number, columnGap: number): CookTextScale {
  return {
    fontSize,
    lineHeight: Math.round(fontSize * LINE_HEIGHT_RATIO),
    letterSpacing: fontSize * TRACKING_EM,
    columnGap,
  };
}

// M is the 28pt default. L / XL step up 6pt each from it, as the old 20pt scale
// did, with the same line-height ratio and tracking. columnGap (the inter-word
// space in the flex-wrap layout) is about a quarter em.
export const COOK_TEXT_SCALE: Record<CookTextSize, CookTextScale> = {
  M: stepScale(COOK_STEP_BASE_SIZE, 7),
  L: stepScale(COOK_STEP_BASE_SIZE + 6, 8),
  XL: stepScale(COOK_STEP_BASE_SIZE + 12, 10),
};

// Bounds how far Dynamic Type can scale the (already slider-scaled) step text,
// so XL + max accessibility setting can't compound into a layout-breaking size.
// The step content lives in a ScrollView, so anything past this just scrolls.
export const COOK_TEXT_MAX_FONT_MULTIPLIER = 1.4;

const STORAGE_KEY = 'mesa.cookmode.textSize';

function isCookTextSize(value: unknown): value is CookTextSize {
  return value === 'M' || value === 'L' || value === 'XL';
}

// Persisted locally so a user who needs XL gets it every session. Defaults to M
// on any read failure or first run.
export async function loadCookTextSize(): Promise<CookTextSize> {
  try {
    const stored = await AsyncStorage.getItem(STORAGE_KEY);
    return isCookTextSize(stored) ? stored : 'M';
  } catch (e) {
    console.error('[cookmode] failed to load text size', e);
    return 'M';
  }
}

export async function saveCookTextSize(size: CookTextSize): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, size);
  } catch (e) {
    console.error('[cookmode] failed to save text size', e);
  }
}
