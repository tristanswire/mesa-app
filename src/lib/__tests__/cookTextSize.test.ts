import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import {
  CHIP_MIN_SCALE,
  COOK_TEXT_SIZE_NAMES,
  cookStepType,
  fitChip,
  nextCookTextSize,
  parseStoredCookTextSize,
} from '../cookTextSize.ts';

Deno.test('Aa cycles 24, 28, 32 and back to 24', () => {
  assertEquals(nextCookTextSize(24), 28);
  assertEquals(nextCookTextSize(28), 32);
  assertEquals(nextCookTextSize(32), 24);
});

Deno.test('sizes have spoken names', () => {
  assertEquals(COOK_TEXT_SIZE_NAMES, { 24: 'Regular', 28: 'Large', 32: 'Extra large' });
});

Deno.test('old M, L and XL settings migrate to 24, 28 and 32', () => {
  assertEquals(parseStoredCookTextSize('M'), { size: 24, migrated: true });
  assertEquals(parseStoredCookTextSize('L'), { size: 28, migrated: true });
  assertEquals(parseStoredCookTextSize('XL'), { size: 32, migrated: true });
});

Deno.test('new settings read back as they were saved', () => {
  assertEquals(parseStoredCookTextSize('24'), { size: 24, migrated: false });
  assertEquals(parseStoredCookTextSize('28'), { size: 28, migrated: false });
  assertEquals(parseStoredCookTextSize('32'), { size: 32, migrated: false });
});

Deno.test('nothing stored, or anything unknown, is the 24 default', () => {
  assertEquals(parseStoredCookTextSize(null), { size: 24, migrated: false });
  assertEquals(parseStoredCookTextSize(''), { size: 24, migrated: false });
  assertEquals(parseStoredCookTextSize('xl'), { size: 24, migrated: false });
  assertEquals(parseStoredCookTextSize('30'), { size: 24, migrated: false });
  assertEquals(parseStoredCookTextSize('toString'), { size: 24, migrated: false });
});

Deno.test('step type at the default system scale is the chosen size', () => {
  assertEquals(cookStepType(24, 1), { fontSize: 24, lineHeight: 36, letterSpacing: -0.24, columnGap: 6 });
  assertEquals(cookStepType(28, 1), { fontSize: 28, lineHeight: 42, letterSpacing: -0.28, columnGap: 7 });
  assertEquals(cookStepType(32, 1), { fontSize: 32, lineHeight: 48, letterSpacing: -0.32, columnGap: 8 });
});

Deno.test('Dynamic Type scales up from the chosen size, capped at 1.4x', () => {
  assertEquals(cookStepType(24, 1.2).fontSize, 28.8);
  assertEquals(cookStepType(32, 3.1).fontSize, 44.8);
  assertEquals(cookStepType(32, 3.1).lineHeight, 67);
});

Deno.test('a smaller-than-default system size never shrinks the step text', () => {
  assertEquals(cookStepType(24, 0.82).fontSize, 24);
  assertEquals(cookStepType(28, Number.NaN).fontSize, 28);
});

Deno.test('a chip that fits keeps full size', () => {
  assertEquals(fitChip(200, 300), { mode: 'fits', scale: 1 });
  assertEquals(fitChip(294, 300), { mode: 'fits', scale: 1 });
});

Deno.test('fitChip keeps the same 2% margin when a chip only just fits', () => {
  // 300 in 300 would round into a clipped chip, so it shrinks by the margin.
  const fit = fitChip(300, 300);
  assertEquals(fit.mode, 'shrinks');
  assertEquals(Math.abs(fit.scale - 0.98) < 1e-9, true);
});

Deno.test('a slightly long chip shrinks, never below 85%', () => {
  const fit = fitChip(330, 300);
  assertEquals(fit.mode, 'shrinks');
  assertEquals(fit.scale >= CHIP_MIN_SCALE && fit.scale < 1, true);
  assertEquals(330 * fit.scale <= 300, true);
});

Deno.test('a chip too long to fit at 85% wraps inside itself at 85%', () => {
  assertEquals(fitChip(400, 300), { mode: 'wraps', scale: CHIP_MIN_SCALE });
});

Deno.test('fitChip before anything is measured keeps full size', () => {
  assertEquals(fitChip(0, 300), { mode: 'fits', scale: 1 });
  assertEquals(fitChip(400, 0), { mode: 'fits', scale: 1 });
});
