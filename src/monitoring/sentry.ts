import * as Sentry from '@sentry/react-native';
import Constants from 'expo-constants';
import { formatRelease, scrubBreadcrumb, scrubEvent } from '../lib/sentryScrub';

/**
 * Options the native iOS SDK reads at start-up that the JS option type does not
 * list (they are forwarded to it as they are). Its automatic breadcrumbs
 * (network requests with full URLs, UIControl touches, view controllers) are
 * merged into native crash reports without passing through beforeBreadcrumb,
 * so they are off. JS breadcrumbs, already scrubbed, still reach native
 * reports. Key names checked against sentry-cocoa 8.56.1 (pinned by
 * @sentry/react-native 7.2.0, SentyOptionsInternal.m). The spread skips type
 * checking, so re-check them on any Sentry SDK upgrade.
 */
const NATIVE_PRIVACY_OPTIONS = {
  enableAutoBreadcrumbTracking: false,
  enableNetworkBreadcrumbs: false,
};

/**
 * Performance monitoring is off: no traces, spans, app-start, frame, stall or
 * time-to-display data, and no profiling. The SDK adds these integrations
 * whenever tracesSampleRate is a number, even 0, so they are filtered out by
 * name as well as switched off (names from @sentry/react-native 7.2.0; re-check
 * on upgrade). Error and crash reporting are unaffected.
 */
const TRACING_INTEGRATIONS = new Set([
  'AppRegistry',
  'AppStart',
  'HermesProfiling',
  'NativeFrames',
  'ReactNativeTracing',
  'StallTracking',
  'TimeToDisplay',
  'UserInteraction',
]);

/**
 * Crash and error reporting (performance tracing is off). Call once, before
 * the first render.
 *
 * Off unless this is a release build AND `EXPO_PUBLIC_SENTRY_DSN` was baked in,
 * so dev builds, simulators running Metro and any build without a DSN never
 * send anything. Source maps are uploaded at build time by the Sentry Expo
 * plugin using SENTRY_AUTH_TOKEN (an EAS secret); nothing secret is read here.
 *
 * Privacy: no user content (recipe titles, notes, ingredients, names, SQL)
 * may leave the phone. The options below turn off everything that could carry
 * it (PII, screenshots, view hierarchy, Session Replay, failed-request
 * capture, interaction spans, the native SDK's own breadcrumbs), and
 * lib/sentryScrub cleans every event, transaction and breadcrumb that is left.
 * The share extension never imports this file.
 */
export function initSentry(): void {
  const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
  const config = Constants.expoConfig;

  const bundleIdentifier = config?.ios?.bundleIdentifier;
  const version = config?.version;
  const buildNumber = config?.ios?.buildNumber;
  const build =
    bundleIdentifier && version && buildNumber
      ? formatRelease({ bundleIdentifier, version, buildNumber })
      : undefined;

  // app.config.js copies the EAS build profile (development / preview /
  // production) into `extra`. Absent means a local build.
  const rawProfile: unknown = config?.extra?.easBuildProfile;
  const profile = typeof rawProfile === 'string' && rawProfile ? rawProfile : undefined;

  Sentry.init({
    ...NATIVE_PRIVACY_OPTIONS,
    dsn,
    enabled: !__DEV__ && !!dsn,
    environment: profile ?? (__DEV__ ? 'development' : 'unknown'),
    release: build?.release,
    dist: build?.dist,
    tracesSampleRate: 0,
    enableAutoPerformanceTracing: false,
    enableAppStartTracking: false,
    enableNativeFramesTracking: false,
    enableStallTracking: false,
    integrations: (defaults) => defaults.filter((integration) => !TRACING_INTEGRATIONS.has(integration.name)),
    // No user email or IP: the SDK neither attaches them nor asks Sentry to
    // infer the IP. scrubEvent drops `user` from JS events; native crash
    // reports and sessions still carry the SDK's random install id.
    sendDefaultPii: false,
    attachScreenshot: false,
    attachViewHierarchy: false,
    // No Session Replay: no replaysSessionSampleRate / replaysOnErrorSampleRate
    // and no replay integration. Keep it that way.
    enableCaptureFailedRequests: false,
    enableUserInteractionTracing: false,
    // Recipes stay on the phone: strip anything that could carry their text.
    beforeSend: (event) => scrubEvent(event),
    beforeSendTransaction: (event) => scrubEvent(event),
    // A null return drops the breadcrumb (every console breadcrumb, for one).
    beforeBreadcrumb: (breadcrumb) => scrubBreadcrumb(breadcrumb),
  });
}

export type HomeDataQuery = 'recipes' | 'cooks' | 'user-id';

/**
 * Reports a failed Home read: one of the live queries, or the user id from
 * storage (Home then falls back to the first-run or nothing-cooked doors).
 * The event carries a fixed message and three tags: `area=home-data`, which query failed, and the error's class name (tags, not
 * `extra`, because scrubEvent drops `extra`). Never the original error:
 * a drizzle query error embeds the SQL and its parameters, and Mesa's events
 * hold no recipe content or user identity. No `cause` either, since Sentry
 * would forward its message.
 */
export function reportHomeDataError(query: HomeDataQuery, error: unknown): void {
  const errorName = error instanceof Error ? error.name : typeof error;
  Sentry.captureException(new Error(`Home data query failed: ${query}`), {
    tags: { area: 'home-data', query, error_name: errorName },
  });
}
