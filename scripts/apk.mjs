// Build the Android app: web build -> android assets -> Gradle ->
// dist/tessaburg.apk and dist/tessaburg.aab
//
//   npm run apk            release APK (install it directly) and App Bundle
//                          (upload it to Google Play), both signed with your
//                          release key; makes the key the first time
//   npm run apk -- debug   debug APK (debuggable, signed with the debug key)
//
// Needs a JDK (17+) and the Android SDK (ANDROID_HOME, or sdk.dir in
// android/local.properties). Gradle itself comes from the wrapper.
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, packWeb, run } from './app-web.mjs';

const ANDROID = join(ROOT, 'android');
const debug = process.argv.includes('debug');

// 1-2. the web game, with bundled fonts, into the app's assets
packWeb(join(ANDROID, 'app', 'src', 'main', 'assets', 'www'));

// 3. Android SDK location
const local = join(ANDROID, 'local.properties');
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
if (!existsSync(local)) {
  if (!sdk) {
    console.error('apk: set ANDROID_HOME to your Android SDK, or write sdk.dir=... into android/local.properties');
    process.exit(1);
  }
  writeFileSync(local, `sdk.dir=${sdk.replace(/\\/g, '\\\\')}\n`);
}

// 4. a release signing key, made once and kept out of git (android/keystore/)
if (!debug) {
  const dir = join(ANDROID, 'keystore');
  const props = join(dir, 'keystore.properties');
  if (!existsSync(props)) {
    mkdirSync(dir, { recursive: true });
    const pass = randomBytes(18).toString('base64url');
    run('keytool', ['-genkeypair', '-v', '-keystore', join(dir, 'gridhaven-release.jks'), '-alias', 'gridhaven',
      '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000', '-storepass', pass, '-keypass', pass,
      '-dname', 'CN=Tessaburg, O=Pizza Technologies']);
    writeFileSync(props, `storeFile=gridhaven-release.jks\nstorePassword=${pass}\nkeyAlias=gridhaven\nkeyPassword=${pass}\n`);
    console.log('apk: made a signing key in android/keystore/. Keep it: updates must be signed with the same key.');
  }
}

// 5. Gradle
const gradlew = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
run(gradlew, debug ? ['assembleDebug', '--console=plain'] : ['assembleRelease', 'bundleRelease', '--console=plain'], ANDROID);

const outputs = join(ANDROID, 'app', 'build', 'outputs');
const copies = debug
  ? [[join(outputs, 'apk', 'debug', 'app-debug.apk'), 'tessaburg-debug.apk']]
  : [[join(outputs, 'apk', 'release', 'app-release.apk'), 'tessaburg.apk'],
    [join(outputs, 'bundle', 'release', 'app-release.aab'), 'tessaburg.aab']];
mkdirSync(join(ROOT, 'dist'), { recursive: true });
for (const [from, name] of copies) {
  copyFileSync(from, join(ROOT, 'dist', name));
  console.log(`apk: ${join(ROOT, 'dist', name)}`);
}
