import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import {
  MAX_DISPLAY_NAME_LENGTH,
  formatHomeGreeting,
  getTimeWord,
  nameInitial,
  normalizeDisplayName,
} from '../greeting.ts';

// Local-time constructors: the greeting reads getHours(), the user's wall clock.
const at = (hour: number, minute = 0) => new Date(2026, 10, 30, hour, minute);

Deno.test('time word changes at 12:00 and 17:00, and the small hours are Morning', () => {
  assertEquals(getTimeWord(at(0, 0)), 'Morning');
  assertEquals(getTimeWord(at(4, 59)), 'Morning');
  assertEquals(getTimeWord(at(11, 59)), 'Morning');
  assertEquals(getTimeWord(at(12, 0)), 'Afternoon');
  assertEquals(getTimeWord(at(16, 59)), 'Afternoon');
  assertEquals(getTimeWord(at(17, 0)), 'Evening');
  assertEquals(getTimeWord(at(23, 59)), 'Evening');
});

Deno.test('a name goes after a comma, then the state ending', () => {
  assertEquals(formatHomeGreeting(at(19), 'Sam', 'Where to?'), 'Evening, Sam. Where to?');
  assertEquals(formatHomeGreeting(at(8), 'Sam', 'Ready to cook?'), 'Morning, Sam. Ready to cook?');
});

Deno.test('no name drops the comma: "{TimeWord}. {ending}"', () => {
  assertEquals(formatHomeGreeting(at(19), null, 'Where to?'), 'Evening. Where to?');
  assertEquals(formatHomeGreeting(at(19), undefined, 'Where to?'), 'Evening. Where to?');
  assertEquals(formatHomeGreeting(at(14), '   ', 'Add your first recipe.'), 'Afternoon. Add your first recipe.');
});

Deno.test('the greeting follows the time value it is given, not the clock', () => {
  assertEquals(formatHomeGreeting(at(11, 59), 'Sam', 'Where to?'), 'Morning, Sam. Where to?');
  assertEquals(formatHomeGreeting(at(12, 1), 'Sam', 'Where to?'), 'Afternoon, Sam. Where to?');
});

Deno.test('normalizeDisplayName trims and collapses whitespace', () => {
  assertEquals(normalizeDisplayName('  Sam  '), 'Sam');
  assertEquals(normalizeDisplayName('Mary   Ann'), 'Mary Ann');
  assertEquals(normalizeDisplayName('\n\tSam\n'), 'Sam');
});

Deno.test('normalizeDisplayName returns null for blank or non-string input', () => {
  assertEquals(normalizeDisplayName(''), null);
  assertEquals(normalizeDisplayName('   \n '), null);
  assertEquals(normalizeDisplayName(null), null);
  assertEquals(normalizeDisplayName(undefined), null);
});

Deno.test('normalizeDisplayName caps at 30 characters', () => {
  assertEquals(MAX_DISPLAY_NAME_LENGTH, 30);
  const long = 'A'.repeat(45);
  assertEquals(normalizeDisplayName(long), 'A'.repeat(30));
  assertEquals(normalizeDisplayName('B'.repeat(30)), 'B'.repeat(30));
});

Deno.test('the cap never splits an emoji or leaves a trailing space', () => {
  // 29 letters then a two-unit emoji: 30 code points, 31 UTF-16 units.
  const name = `${'a'.repeat(29)}🍳`;
  assertEquals(normalizeDisplayName(name), name);
  // The cut lands just after a space: that space is dropped.
  assertEquals(normalizeDisplayName(`${'a'.repeat(29)} bcd`), 'a'.repeat(29));
});

Deno.test('nameInitial is the first letter, uppercased', () => {
  assertEquals(nameInitial('sam'), 'S');
  assertEquals(nameInitial('  élodie '), 'É');
  assertEquals(nameInitial('maria'), 'M');
});

Deno.test('nameInitial keeps a leading emoji whole', () => {
  assertEquals(nameInitial('🍳 Sam'), '🍳');
});

Deno.test('nameInitial is null without a name, so the chef hat shows', () => {
  assertEquals(nameInitial(null), null);
  assertEquals(nameInitial(''), null);
  assertEquals(nameInitial('   '), null);
});
