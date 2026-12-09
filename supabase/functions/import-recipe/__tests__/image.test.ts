import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { bytesToBase64 } from '../image.ts';

Deno.test('bytesToBase64 matches standard base64', () => {
  assertEquals(bytesToBase64(new Uint8Array([])), '');
  assertEquals(bytesToBase64(new TextEncoder().encode('Man')), 'TWFu');
  assertEquals(bytesToBase64(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), '/9j/4A==');
});

Deno.test('bytesToBase64 handles images larger than one chunk', () => {
  const bytes = new Uint8Array(100_000).map((_, i) => i % 256);
  const decoded = Uint8Array.from(atob(bytesToBase64(bytes)), (c) => c.charCodeAt(0));
  assertEquals(decoded, bytes);
});
