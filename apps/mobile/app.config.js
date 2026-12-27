const path = require('node:path');

/**
 * app.json holds everything that never changes; this file adds what depends on the kind of build.
 *
 * A build with no relay (the downloadable app) uses neither the camera nor the network, so it does not ask Android
 * for them; `hasServer()` in src/config.ts hides the matching buttons. The microphone stays: the learner can record a
 * note in their own language on a card, and Android asks the first time.
 */
const NEVER = [
  // Pulled in by libraries; nothing in the app draws over other apps, reads shared files or plays in the background.
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.READ_EXTERNAL_STORAGE',
  'android.permission.WRITE_EXTERNAL_STORAGE',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
];
const NEEDS_SERVER = ['android.permission.CAMERA', 'android.permission.INTERNET'];

module.exports = ({ config }) => {
  const release = process.env.NODE_ENV === 'production';
  const offline = release && !process.env.EXPO_PUBLIC_SERVER_URL;
  return {
    ...config,
    android: { ...config.android, blockedPermissions: [...NEVER, ...(offline ? NEEDS_SERVER : [])] },
    plugins: [...config.plugins, path.join(__dirname, 'plugins/withReleaseSigning.js')],
  };
};
