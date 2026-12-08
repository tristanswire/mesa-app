module.exports = function (api) {
  // Cached per NODE_ENV rather than forever: the plugin list below differs
  // between development and production bundles.
  api.cache.using(() => process.env.NODE_ENV);
  const isProduction = process.env.NODE_ENV === 'production';

  const plugins = [['inline-import', { extensions: ['.sql'] }]];

  // Release bundles drop console.log / info / debug (and the like), so nothing
  // chatty ships. `error` and `warn` stay as the only logging a production
  // build should have. Sentry drops console breadcrumbs (lib/sentryScrub), since
  // a logged drizzle error can carry SQL parameters.
  if (isProduction) {
    plugins.push(['transform-remove-console', { exclude: ['error', 'warn'] }]);
  }

  // Reanimated 4 ships its Babel plugin under react-native-worklets (it was
  // 'react-native-reanimated/plugin' in v3). It MUST stay LAST in this list
  // — it rewrites worklet function bodies and has to see the output of every
  // other transform. Adding a plugin after it silently breaks animations at
  // runtime with no build error.
  plugins.push('react-native-worklets/plugin');

  return {
    presets: ['babel-preset-expo'],
    plugins,
  };
};
