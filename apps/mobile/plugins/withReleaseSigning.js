const { withAppBuildGradle } = require('expo/config-plugins');

/**
 * Signs release builds with the project's own key when one is supplied, and with the template's debug key when not
 * (pull requests, your own computer). `android/` is generated on every build, so the change is made here.
 *
 *   PICTOCONNECT_KEYSTORE           path to the keystore file
 *   PICTOCONNECT_KEYSTORE_PASSWORD  its password (the key uses the same one)
 */
const DEBUG_BLOCK = `    signingConfigs {
        debug {`;
const RELEASE_USES_DEBUG = /(\n {8}release \{[^}]*?\n {12})signingConfig signingConfigs\.debug/;

module.exports = (config) =>
  withAppBuildGradle(config, (c) => {
    const before = c.modResults.contents;
    if (!before.includes(DEBUG_BLOCK) || !RELEASE_USES_DEBUG.test(before)) {
      throw new Error('withReleaseSigning: the generated build.gradle no longer looks as expected. Update plugins/withReleaseSigning.js.');
    }
    c.modResults.contents = before
      .replace(
        DEBUG_BLOCK,
        `    signingConfigs {
        release {
            if (System.getenv('PICTOCONNECT_KEYSTORE')) {
                storeFile file(System.getenv('PICTOCONNECT_KEYSTORE'))
                storeType 'pkcs12'
                storePassword System.getenv('PICTOCONNECT_KEYSTORE_PASSWORD')
                keyAlias 'pictoconnect'
                keyPassword System.getenv('PICTOCONNECT_KEYSTORE_PASSWORD')
            }
        }
        debug {`,
      )
      .replace(RELEASE_USES_DEBUG, `$1signingConfig System.getenv('PICTOCONNECT_KEYSTORE') ? signingConfigs.release : signingConfigs.debug`);
    return c;
  });
