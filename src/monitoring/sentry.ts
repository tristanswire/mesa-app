import * as Sentry from '@sentry/react-native';
import Constants from 'expo-constants';
import { formatRelease, scrubBreadcrumb, scrubEvent } from '../lib/sentryScrub';

/**
 * Crash and performance reporting. Call once, before the first render.
 *
 * Off unless this is a release build AND `EXPO_PUBLIC_SENTRY_DSN` was baked in,
 * so dev builds, simulators running Metro and any build without a DSN never
 * send anything. Source maps are uploaded at build time by the Sentry Expo
 * plugin using SENTRY_AUTH_TOKEN (an EAS secret); nothing secret is read here.
 *
 * Deliberately not enabled: session replay, screenshots, view hierarchy, user
 * identity, and the share extension (it never imports this file).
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
    dsn,
    enabled: !__DEV__ && !!dsn,
    environment: profile ?? (__DEV__ ? 'development' : 'unknown'),
    release: build?.release,
    dist: build?.dist,
    tracesSampleRate: 0.1,
    sendDefaultPii: false,
    // Recipes stay on the phone: strip anything that could carry their text.
    beforeSend: (event) => scrubEvent(event),
    beforeSendTransaction: (event) => scrubEvent(event),
    beforeBreadcrumb: (breadcrumb) => scrubBreadcrumb(breadcrumb),
  });
}

export type HomeDataQuery = 'recipes' | 'cooks';

/**
 * Reports a failed Home live query (Home then falls back to the first-run or
 * nothing-cooked doors). The event carries a fixed message and three tags:
 * `area=home-data`, which query failed, and the error's class name (tags, not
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
