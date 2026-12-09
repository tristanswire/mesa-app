// Profile's version line, "Mesa 1.2.0 (14)".
//
// The installed app is the source of truth: its version and build number come
// from the native binary (expo-application), which EAS sets at build time
// whatever app.json says. app.json (expo-constants) is a fallback for
// development only, where a native value can be missing. A release build never
// shows a number the binary doesn't carry.

export type VersionParts = {
  version: string | null | undefined;
  build: string | null | undefined;
};

function clean(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export function formatVersionLine(
  native: VersionParts,
  config: VersionParts,
  isDevelopment: boolean,
): string {
  const version = clean(native.version) ?? (isDevelopment ? clean(config.version) : null);
  const build = clean(native.build) ?? (isDevelopment ? clean(config.build) : null);
  if (!version) return 'Mesa';
  return build ? `Mesa ${version} (${build})` : `Mesa ${version}`;
}
