import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import {
  formatRelease,
  redactUrls,
  scrubBreadcrumb as scrubCrumb,
  scrubEvent as scrubEv,
  type ScrubbableBreadcrumb,
  type ScrubbableEvent,
} from '../sentryScrub.ts';

// The scrubbers are generic so Sentry's own event types pass through them
// unchanged. Widening here keeps the literal inputs from fixing the result type.
const scrubBreadcrumb = (c: ScrubbableBreadcrumb & { category?: string }): ScrubbableBreadcrumb & { category?: string } =>
  scrubCrumb(c);
type Crumb = ScrubbableBreadcrumb & { category?: string };
const scrubEvent = (
  e: Omit<ScrubbableEvent, 'breadcrumbs'> & { level?: string; breadcrumbs?: Crumb[] },
): Omit<ScrubbableEvent, 'breadcrumbs'> & { level?: string; breadcrumbs?: Crumb[] } => scrubEv(e);

Deno.test('redactUrls replaces http, https, custom-scheme and www links', () => {
  assertEquals(redactUrls('see https://example.com/recipe?id=1#top now'), 'see [url] now');
  assertEquals(redactUrls('open mesa://import?prefilledUrl=https%3A%2F%2Fa.b/c'), 'open [url]');
  assertEquals(redactUrls('at www.seriouseats.com/pasta'), 'at [url]');
  assertEquals(redactUrls('(http://a.example/x) and "https://b.example/y"'), '([url]) and "[url]"');
});

Deno.test('redactUrls leaves ordinary text alone', () => {
  assertEquals(redactUrls('TypeError: undefined is not a function'), 'TypeError: undefined is not a function');
  assertEquals(redactUrls('Chicken: 2 cups flour'), 'Chicken: 2 cups flour');
});

Deno.test('breadcrumb data keeps only status, method and logger', () => {
  const crumb = scrubBreadcrumb({
    category: 'fetch',
    message: 'POST https://abc.supabase.co/functions/v1/import-recipe',
    data: {
      url: 'https://abc.supabase.co/functions/v1/import-recipe',
      method: 'POST',
      status_code: 200,
      request_body_size: 1234,
      body: '{"text":"2 cups flour, 1 tsp salt"}',
    },
  });
  assertEquals(crumb.message, 'POST [url]');
  assertEquals(crumb.data, { method: 'POST', status_code: 200 });
  assertEquals(crumb.category, 'fetch');
});

Deno.test('console breadcrumbs lose their logged arguments', () => {
  const crumb = scrubBreadcrumb({
    category: 'console',
    message: '[import] failed for https://example.com/soup',
    data: { logger: 'console', arguments: ['[import] failed', { title: 'Grandma soup' }] },
  });
  assertEquals(crumb.message, '[import] failed for [url]');
  assertEquals(crumb.data, { logger: 'console' });
});

Deno.test('a breadcrumb with nothing allowed has no data at all', () => {
  const crumb = scrubBreadcrumb({ category: 'ui.click', data: { text: 'Grandma soup' } });
  assertEquals('data' in crumb, false);
});

Deno.test('scrubBreadcrumb does not modify its input', () => {
  const input = { message: 'GET https://a.b/c', data: { url: 'https://a.b/c', method: 'GET' } };
  scrubBreadcrumb(input);
  assertEquals(input, { message: 'GET https://a.b/c', data: { url: 'https://a.b/c', method: 'GET' } });
});

Deno.test('events lose request, user and extra', () => {
  const event = scrubEvent({
    request: { data: '{"url":"https://example.com/soup"}', cookies: { a: 'b' }, url: 'https://x.y' },
    user: { id: 'abc', ip_address: '1.2.3.4' },
    extra: { recipeTitle: 'Grandma soup' },
    level: 'error',
  });
  assertEquals(event.request, undefined);
  assertEquals(event.user, undefined);
  assertEquals(event.extra, undefined);
  assertEquals(event.level, 'error');
});

Deno.test('events keep their exception but lose URLs in its text', () => {
  const event = scrubEvent({
    message: 'Import failed: https://example.com/soup',
    exception: { values: [{ value: 'Cannot parse https://example.com/soup', type: 'Error' } as { value?: string }] },
  });
  assertEquals(event.message, 'Import failed: [url]');
  assertEquals(event.exception?.values?.[0].value, 'Cannot parse [url]');
  assertEquals((event.exception?.values?.[0] as { type?: string }).type, 'Error');
});

Deno.test('events scrub every breadcrumb they carry', () => {
  const event = scrubEvent({
    breadcrumbs: [
      { message: 'GET https://a.b/c', data: { url: 'https://a.b/c', status_code: 200 } },
      { category: 'ui.click', data: { text: 'Grandma soup' } },
    ],
  });
  assertEquals(event.breadcrumbs, [
    { message: 'GET [url]', data: { status_code: 200 } },
    { category: 'ui.click' },
  ]);
});

Deno.test('transaction spans lose URLs and URL-like data', () => {
  const event = scrubEvent({
    spans: [
      {
        description: 'POST https://abc.supabase.co/functions/v1/import-recipe',
        data: { 'http.url': 'https://abc.supabase.co/x', 'http.query': 'a=b', 'http.response.status_code': 200 },
      },
      { description: 'Component render', data: { name: 'HomeScreen' } },
    ],
  });
  assertEquals(event.spans, [
    { description: 'POST [url]', data: { 'http.response.status_code': 200 } },
    { description: 'Component render', data: { name: 'HomeScreen' } },
  ]);
});

Deno.test('an event with nothing to scrub passes through intact', () => {
  assertEquals(scrubEvent({ message: 'boom' }), {
    message: 'boom',
    request: undefined,
    user: undefined,
    extra: undefined,
  });
});

Deno.test('release and dist follow Sentry\'s bundle@version+build form', () => {
  assertEquals(
    formatRelease({ bundleIdentifier: 'com.tristanswire.mesa', version: '1.0.0', buildNumber: '14' }),
    { release: 'com.tristanswire.mesa@1.0.0+14', dist: '14' },
  );
});
