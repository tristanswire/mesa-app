import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { formatVersionLine } from '../appVersion.ts';

const CONFIG = { version: '1.0.0', build: '9' };

Deno.test('the installed app wins over app.json', () => {
  assertEquals(formatVersionLine({ version: '1.2.0', build: '14' }, CONFIG, false), 'Mesa 1.2.0 (14)');
  assertEquals(formatVersionLine({ version: '1.2.0', build: '14' }, CONFIG, true), 'Mesa 1.2.0 (14)');
});

Deno.test('development falls back to app.json for a missing native value', () => {
  assertEquals(formatVersionLine({ version: null, build: null }, CONFIG, true), 'Mesa 1.0.0 (9)');
  assertEquals(formatVersionLine({ version: '1.2.0', build: '' }, CONFIG, true), 'Mesa 1.2.0 (9)');
});

Deno.test('a release build never shows app.json numbers', () => {
  assertEquals(formatVersionLine({ version: null, build: null }, CONFIG, false), 'Mesa');
  assertEquals(formatVersionLine({ version: '1.2.0', build: null }, CONFIG, false), 'Mesa 1.2.0');
});

Deno.test('no version at all reads just "Mesa"', () => {
  assertEquals(formatVersionLine({ version: ' ', build: '14' }, { version: null, build: null }, true), 'Mesa');
});
