// Cook Mode step-text size: the Aa button cycles 24 → 28 → 32 → 24. Pure (no
// React Native) so the rules can be unit-tested under Deno; the storage lives
// in src/screens/CookMode/textSize.ts.

export type CookTextSize = 24 | 28 | 32;

export const COOK_TEXT_SIZES: readonly CookTextSize[] = [24, 28, 32];

export const DEFAULT_COOK_TEXT_SIZE: CookTextSize = 24;

/** Spoken in the Aa button's accessibility label. */
export const COOK_TEXT_SIZE_NAMES: Record<CookTextSize, string> = {
  24: 'Regular',
  28: 'Large',
  32: 'Extra large',
};

/** The size after this one, wrapping from 32 back to 24. */
export function nextCookTextSize(size: CookTextSize): CookTextSize {
  const i = COOK_TEXT_SIZES.indexOf(size);
  return COOK_TEXT_SIZES[(i + 1) % COOK_TEXT_SIZES.length];
}

/** The size settings stored before the Aa button, and what each becomes. */
const LEGACY_SIZES: Record<string, CookTextSize> = { M: 24, L: 28, XL: 32 };

/**
 * Read a stored value: "24" / "28" / "32" as is, the old "M" / "L" / "XL"
 * migrated to 24 / 28 / 32, anything else (nothing stored, garbage) the
 * default. `migrated` says the stored value was an old one and should be
 * rewritten.
 */
export function parseStoredCookTextSize(stored: string | null): { size: CookTextSize; migrated: boolean } {
  if (stored === '24' || stored === '28' || stored === '32') {
    return { size: Number(stored) as CookTextSize, migrated: false };
  }
  if (stored !== null && Object.prototype.hasOwnProperty.call(LEGACY_SIZES, stored)) {
    return { size: LEGACY_SIZES[stored], migrated: true };
  }
  return { size: DEFAULT_COOK_TEXT_SIZE, migrated: false };
}

/** How far Dynamic Type can scale step text above the chosen size. */
export const COOK_TEXT_MAX_FONT_SCALE = 1.4;

export type CookStepType = {
  fontSize: number;
  lineHeight: number;
  letterSpacing: number;
  /** The inter-word space in the step's flex-wrap layout, about a quarter em. */
  columnGap: number;
};

/**
 * The step text's type at a chosen size and the system font scale. Dynamic
 * Type scales up from the chosen size, capped at 1.4× so the largest setting
 * with 32 can't break the layout (past that the step scrolls), and never
 * below it: a system setting smaller than default leaves the size as chosen.
 * 500 weight, line-height 1.5, tracking -0.01em.
 */
export function cookStepType(size: CookTextSize, fontScale: number): CookStepType {
  const scale = Number.isFinite(fontScale) ? Math.min(Math.max(fontScale, 1), COOK_TEXT_MAX_FONT_SCALE) : 1;
  const fontSize = Math.round(size * scale * 10) / 10;
  return {
    fontSize,
    lineHeight: Math.round(fontSize * 1.5),
    letterSpacing: Math.round(fontSize * -0.01 * 100) / 100,
    columnGap: Math.round(fontSize * 0.25),
  };
}

/** The smallest a long ingredient chip may shrink to, as a share of the step size. */
export const CHIP_MIN_SCALE = 0.85;

/**
 * How a chip of a given natural (one-line, full-size) width fits a line:
 * - fits: full size, one line;
 * - shrinks: one line at `scale` (between 0.85 and 1);
 * - wraps: at 0.85, its text wrapping inside the chip.
 * Widths are the text's own, without the chip's padding. A small margin keeps
 * rounding in the text engine from wrapping a chip that should just fit.
 */
const FIT_MARGIN = 0.98;

export function fitChip(
  naturalWidth: number,
  availableWidth: number,
): { mode: 'fits' | 'shrinks' | 'wraps'; scale: number } {
  if (!(naturalWidth > 0) || !(availableWidth > 0)) return { mode: 'fits', scale: 1 };
  // Both checks keep the same 2% margin, so a chip that only just "fits"
  // isn't clipped by the text engine's rounding.
  const room = availableWidth * FIT_MARGIN;
  if (naturalWidth <= room) return { mode: 'fits', scale: 1 };
  const scale = room / naturalWidth;
  if (scale >= CHIP_MIN_SCALE) return { mode: 'shrinks', scale };
  return { mode: 'wraps', scale: CHIP_MIN_SCALE };
}
