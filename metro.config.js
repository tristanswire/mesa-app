const { getSentryExpoConfig } = require('@sentry/react-native/metro');
const { withShareExtension } = require('expo-share-extension/metro');

// Sentry's helper returns Expo's default Metro config plus Debug IDs in the
// bundle and source maps (what lets EAS builds upload maps that match). The
// share extension wrapper then layers its own bundle routing on top.
const config = withShareExtension(getSentryExpoConfig(__dirname));
config.resolver.sourceExts.push('sql');

module.exports = config;
