import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import {
  containsSql,
  formatRelease,
  redactUrls,
  scrubBreadcrumb as scrubCrumb,
  scrubEvent as scrubEv,
  urlHost,
  type ScrubbableBreadcrumb,
  type ScrubbableEvent,
} from '../sentryScrub.ts';

// The scrubbers are generic so Sentry's own event types pass through them
// unchanged. Widening here keeps the literal inputs from fixing the result type.
type Crumb = ScrubbableBreadcrumb & { level?: string };
const scrubBreadcrumb = (c: Crumb): Crumb | null => scrubCrumb(c);
type Exception = { type?: string; value?: string; mechanism?: { type: string } };
type Event = Omit<ScrubbableEvent, 'breadcrumbs' | 'exception'> & {
  level?: string;
  tags?: Record<string, string>;
  contexts?: { device?: { name?: unknown; model?: string }; os?: { name: string } };
  breadcrumbs?: Crumb[];
  exception?: { values?: Exception[] };
};
const scrubEvent = (e: Event): Event => scrubEv(e);

// A drizzle error as expo-sqlite surfaces it: the statement and its parameters.
const DRIZZLE_MESSAGE =
  'Failed query: update "cooks" set "notes" = ?, "rating" = ? where "cooks"."id" = ?\n' +
  'params: Added more garlic for Sam\'s birthday,5,7c1d';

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

Deno.test('fetch breadcrumbs keep method, host and status and lose the URL and body', () => {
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
  assertEquals(crumb?.message, 'POST [url]');
  assertEquals(crumb?.data, { method: 'POST', status_code: 200, host: 'abc.supabase.co' });
  assertEquals(crumb?.category, 'fetch');
});

Deno.test('console breadcrumbs are dropped entirely', () => {
  assertEquals(
    scrubBreadcrumb({
      category: 'console',
      level: 'error',
      message: `[postcook] save failed Error: ${DRIZZLE_MESSAGE}`,
      data: { logger: 'console', arguments: ['[postcook] save failed', { title: 'Pancakes' }] },
    }),
    null,
  );
  assertEquals(scrubBreadcrumb({ category: 'console', message: 'harmless' }), null);
});

Deno.test('touch breadcrumbs keep component names and lose labels', () => {
  const crumb = scrubBreadcrumb({
    category: 'touch',
    level: 'info',
    message: 'Touch event within element: Cook again, Pancakes',
    data: {
      path: [
        { name: 'Pressable', label: 'Cook again, Pancakes', element: 'View', file: 'HomeScreen.tsx' },
        { name: 'HomeDoor', label: 'Cook again, Pancakes' },
        { label: 'Pancakes' },
        { name: 'HomeView' },
      ],
    },
  });
  assertEquals(crumb, {
    category: 'touch',
    level: 'info',
    message: 'Touch event within element: Pressable',
    data: { path: [{ name: 'Pressable' }, { name: 'HomeDoor' }, { name: 'HomeView' }] },
  });
  assertEquals(JSON.stringify(crumb).includes('Pancakes'), false);
});

Deno.test('a touch breadcrumb with only labels keeps nothing but its category', () => {
  assertEquals(
    scrubBreadcrumb({
      category: 'touch',
      message: 'Touch event within element: Grandma soup',
      data: { path: [{ label: 'Grandma soup' }] },
    }),
    { category: 'touch' },
  );
});

Deno.test('ui breadcrumbs lose their text', () => {
  assertEquals(scrubBreadcrumb({ category: 'ui.click', message: 'Grandma soup', data: { text: 'Grandma soup' } }), {
    category: 'ui.click',
  });
});

Deno.test('navigation breadcrumbs keep route names and lose params', () => {
  const crumb = scrubBreadcrumb({
    category: 'navigation',
    message: 'Navigation to RecipeDetail',
    data: {
      from: 'Home',
      to: 'RecipeDetail',
      params: { recipeId: '7c1d', title: 'Pancakes' },
      previous_route_params: { query: 'pancakes' },
    },
  });
  assertEquals(crumb, {
    category: 'navigation',
    message: 'Navigation to RecipeDetail',
    data: { from: 'Home', to: 'RecipeDetail' },
  });
});

Deno.test('a navigation breadcrumb whose message carries params is rebuilt from the route name', () => {
  assertEquals(
    scrubBreadcrumb({ category: 'navigation', message: 'Navigation to Cook {"title":"Pancakes"}', data: { to: 'Cook' } }),
    { category: 'navigation', message: 'Navigation to Cook', data: { to: 'Cook' } },
  );
});

Deno.test('http breadcrumbs keep method, host and status only', () => {
  assertEquals(
    scrubBreadcrumb({
      category: 'xhr',
      data: {
        method: 'GET',
        url: 'https://user:pw@Images.Example.com:8443/pancakes.jpg?title=Pancakes#top',
        status_code: 404,
        request_body_size: 12,
        response_body_size: 512,
        body: 'title=Pancakes',
      },
    }),
    { category: 'xhr', data: { method: 'GET', status_code: 404, host: 'images.example.com' } },
  );
  assertEquals(
    scrubBreadcrumb({ category: 'http', data: { url: 'not a url', reason: 'Pancakes' } }),
    { category: 'http' },
  );
});

Deno.test('urlHost reads only the host', () => {
  assertEquals(urlHost('https://abc.supabase.co/functions/v1/import-recipe?x=1'), 'abc.supabase.co');
  assertEquals(urlHost('http://localhost:8081/index.bundle'), 'localhost');
  assertEquals(urlHost('/relative/path'), undefined);
});

Deno.test('containsSql spots drizzle errors and SQL verbs, not ordinary text', () => {
  assertEquals(containsSql(DRIZZLE_MESSAGE), true);
  assertEquals(containsSql('SELECT * FROM recipes'), true);
  assertEquals(containsSql('insert into "recipes"'), true);
  assertEquals(containsSql('delete from cooks where id = ?'), true);
  assertEquals(containsSql('params: Pancakes'), true);
  assertEquals(containsSql('Home data query failed: recipes'), false);
  assertEquals(containsSql('Home data query failed: user-id'), false);
  assertEquals(containsSql('TypeError: undefined is not a function'), false);
});

Deno.test('other breadcrumbs whose message carries SQL lose the message', () => {
  assertEquals(
    scrubBreadcrumb({ category: 'sentry.event', message: `Error: ${DRIZZLE_MESSAGE}` }),
    { category: 'sentry.event', message: '[redacted]' },
  );
});

Deno.test('other breadcrumbs keep only status, method and logger', () => {
  assertEquals(
    scrubBreadcrumb({
      category: 'app.lifecycle',
      message: 'opened https://example.com/soup',
      data: { logger: 'app', state: 'foreground', title: 'Grandma soup' },
    }),
    { category: 'app.lifecycle', message: 'opened [url]', data: { logger: 'app' } },
  );
  const bare = scrubBreadcrumb({ category: 'sentry.transaction', data: { title: 'Grandma soup' } });
  assertEquals(bare !== null && 'data' in bare, false);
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
    exception: { values: [{ value: 'Cannot parse https://example.com/soup', type: 'Error' }] },
  });
  assertEquals(event.message, 'Import failed: [url]');
  assertEquals(event.exception?.values?.[0].value, 'Cannot parse [url]');
  assertEquals(event.exception?.values?.[0].type, 'Error');
});

Deno.test('events scrub every breadcrumb they carry and drop console ones', () => {
  const event = scrubEvent({
    breadcrumbs: [
      { category: 'fetch', message: 'GET https://a.b/c', data: { url: 'https://a.b/c', status_code: 200 } },
      { category: 'console', message: DRIZZLE_MESSAGE, data: { logger: 'console' } },
      { category: 'ui.click', data: { text: 'Grandma soup' } },
      { category: 'touch', message: 'Touch event within element: Cook again, Pancakes', data: { path: [{ name: 'Pressable', label: 'Cook again, Pancakes' }] } },
    ],
  });
  assertEquals(event.breadcrumbs, [
    { category: 'fetch', message: 'GET [url]', data: { status_code: 200, host: 'a.b' } },
    { category: 'ui.click' },
    { category: 'touch', message: 'Touch event within element: Pressable', data: { path: [{ name: 'Pressable' }] } },
  ]);
});

Deno.test('a drizzle error message is replaced by the error class name', () => {
  const event = scrubEvent({
    exception: {
      values: [
        { type: 'Error', value: DRIZZLE_MESSAGE, mechanism: { type: 'onunhandledrejection' } },
        { type: 'SQLiteError', value: 'Error code 19: NOT NULL constraint failed; params: Pancakes' },
        { value: 'select "title" from "recipes" where "title" like ?' },
      ],
    },
  });
  assertEquals(event.exception?.values, [
    { type: 'Error', value: 'Error', mechanism: { type: 'onunhandledrejection' } },
    { type: 'SQLiteError', value: 'SQLiteError' },
    { value: 'Error' },
  ]);
  assertEquals(JSON.stringify(event).includes('garlic'), false);
});

Deno.test('Home data error messages and tags pass through unchanged', () => {
  for (const query of ['recipes', 'cooks', 'user-id']) {
    const event = scrubEvent({
      exception: { values: [{ type: 'Error', value: `Home data query failed: ${query}` }] },
      tags: { area: 'home-data', query, error_name: 'Error' },
    });
    assertEquals(event.exception?.values?.[0].value, `Home data query failed: ${query}`);
    assertEquals(event.tags, { area: 'home-data', query, error_name: 'Error' });
  }
});

Deno.test('an event message carrying SQL is redacted', () => {
  assertEquals(scrubEvent({ message: DRIZZLE_MESSAGE }).message, '[redacted]');
});

Deno.test('events lose the device name and server name, and keep the rest of the device context', () => {
  const event = scrubEvent({
    server_name: "Sam's iPhone",
    contexts: { device: { name: "Sam's iPhone", model: 'iPhone15,2' }, os: { name: 'iOS' } },
  });
  assertEquals(event.server_name, undefined);
  assertEquals(event.contexts, { device: { model: 'iPhone15,2' }, os: { name: 'iOS' } });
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
