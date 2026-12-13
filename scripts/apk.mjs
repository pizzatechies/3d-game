// Build the Android app: web build -> android assets -> Gradle -> dist/gridhaven.apk
//
//   npm run apk            signed release APK (makes a signing key the first time)
//   npm run apk -- debug   debug APK (debuggable, signed with the debug key)
//
// Needs a JDK (17+) and the Android SDK (ANDROID_HOME, or sdk.dir in
// android/local.properties). Gradle itself comes from the wrapper.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ANDROID = join(ROOT, 'android');
const WWW = join(ANDROID, 'app', 'src', 'main', 'assets', 'www');
const debug = process.argv.includes('debug');
const run = (cmd, args, cwd = ROOT) => execFileSync(cmd, args, { cwd, stdio: 'inherit', env: process.env });

// 1. the web game, as one HTML file
run(process.execPath, [join(ROOT, 'scripts', 'build.mjs')]);

// 2. into the app's assets, with the fonts bundled instead of loaded from Google
rmSync(WWW, { recursive: true, force: true });
mkdirSync(join(WWW, 'fonts'), { recursive: true });
let html = readFileSync(join(ROOT, 'dist', 'index.html'), 'utf8');
const before = html.length;
html = html.replace(/<link[^>]+fonts\.(googleapis|gstatic)\.com[^>]*>\s*/g, '');
if (html.length === before) console.warn('apk: no Google Fonts links found to replace');
html = html.replace('</head>', '<link rel="stylesheet" href="fonts/fonts.css">\n</head>');
writeFileSync(join(WWW, 'index.html'), html);
for (const f of readdirSync(join(ANDROID, 'fonts'))) copyFileSync(join(ANDROID, 'fonts', f), join(WWW, 'fonts', f));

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
      '-dname', 'CN=Gridhaven, O=Gridhaven, C=US']);
    writeFileSync(props, `storeFile=gridhaven-release.jks\nstorePassword=${pass}\nkeyAlias=gridhaven\nkeyPassword=${pass}\n`);
    console.log('apk: made a signing key in android/keystore/. Keep it: updates must be signed with the same key.');
  }
}

// 5. Gradle
const gradlew = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
run(gradlew, [debug ? 'assembleDebug' : 'assembleRelease', '--console=plain'], ANDROID);

const kind = debug ? 'debug' : 'release';
const out = join(ANDROID, 'app', 'build', 'outputs', 'apk', kind, `app-${kind}.apk`);
const dest = join(ROOT, 'dist', debug ? 'gridhaven-debug.apk' : 'gridhaven.apk');
copyFileSync(out, dest);
console.log(`apk: ${dest}`);
