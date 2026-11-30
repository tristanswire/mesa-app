import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import {
  MAX_DISPLAY_NAME_LENGTH,
  formatGreeting,
  getTimeGreeting,
  nameInitial,
  normalizeDisplayName,
} from '../greeting.ts';

// Local-time constructors: the greeting reads getHours(), the user's wall clock.
const at = (hour: number, minute = 0) => new Date(2026, 10, 30, hour, minute);

Deno.test('greeting changes at 5:00, 12:00 and 17:00', () => {
  assertEquals(getTimeGreeting(at(4, 59)), 'Good evening');
  assertEquals(getTimeGreeting(at(5, 0)), 'Good morning');
  assertEquals(getTimeGreeting(at(11, 59)), 'Good morning');
  assertEquals(getTimeGreeting(at(12, 0)), 'Good afternoon');
  assertEquals(getTimeGreeting(at(16, 59)), 'Good afternoon');
  assertEquals(getTimeGreeting(at(17, 0)), 'Good evening');
  assertEquals(getTimeGreeting(at(0, 0)), 'Good evening');
});

Deno.test('a name is appended after a comma', () => {
  assertEquals(formatGreeting(at(19), 'Sam'), 'Good evening, Sam');
  assertEquals(formatGreeting(at(8), 'Sam'), 'Good morning, Sam');
});

Deno.test('no name gives the plain greeting, with no trailing comma', () => {
  assertEquals(formatGreeting(at(19), null), 'Good evening');
  assertEquals(formatGreeting(at(19), undefined), 'Good evening');
  assertEquals(formatGreeting(at(19), ''), 'Good evening');
  assertEquals(formatGreeting(at(19), '   '), 'Good evening');
});

Deno.test('the greeting follows the time value it is given, not the clock', () => {
  const morning = at(11, 59);
  const lunch = at(12, 1);
  assertEquals(formatGreeting(morning, 'Sam'), 'Good morning, Sam');
  assertEquals(formatGreeting(lunch, 'Sam'), 'Good afternoon, Sam');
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
