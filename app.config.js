const { existsSync } = require('node:fs');
const { join } = require('node:path');
const { standins } = require('./scripts/standins');

// Firebase config files are not in git. Without them telemetry is off and the plugins that need them are
// left out, so the build still works. Put in the file of the platform you build before prebuild.
const android = existsSync(join(__dirname, 'google-services.json'));
const ios = existsSync(join(__dirname, 'GoogleService-Info.plist'));
const firebase = android || ios;

// Recordings that are not published yet are silent files here. Only a test build may hold them, and it says so.
const testTools = process.env.APP_TEST_TOOLS === '1';
const silent = standins(join(__dirname, 'assets/sounds'));
if (silent.length && !testTools) throw new Error(`Silent stand-ins cannot ship: ${silent.join(', ')}. For a test build set APP_TEST_TOOLS=1.`);

const PLUGINS = [
  // Firebase's native code is always linked, so these two apply with or without the config files.
  // Firebase 13 for iPhone needs dynamic frameworks. The AdMob SDK is a static binary, so its pod stays static.
  ['expo-build-properties', { ios: { useFrameworks: 'dynamic', forceStaticLinking: ['RNGoogleMobileAds'] } }],
  ['@react-native-firebase/analytics', { ios: { withoutAdIdSupport: true } }],
  ...(firebase ? ['@react-native-firebase/app', '@react-native-firebase/crashlytics'] : []),
];

module.exports = ({ config }) => ({
  ...config,
  plugins: [...(config.plugins ?? []), ...PLUGINS],
  android: { ...config.android, ...(android ? { googleServicesFile: './google-services.json' } : {}) },
  ios: { ...config.ios, ...(ios ? { googleServicesFile: './GoogleService-Info.plist' } : {}) },
  // APP_TEST_TOOLS=1 adds the test crash row to a build that is not for release. Never set it for a store build.
  extra: { ...config.extra, firebase, testTools, silent },
});
