// Wraps app.json (passed in as `config`) to add values only known at build
// time. Everything else stays in app.json.
module.exports = ({ config }) => ({
  ...config,
  extra: {
    ...config.extra,
    // Set by EAS Build to the profile name (development / preview /
    // production). Sentry reads it as the event environment. Absent on a
    // local build or `expo start`.
    easBuildProfile: process.env.EAS_BUILD_PROFILE || undefined,
  },
});
