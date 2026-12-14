// Build the iPhone/iPad app: web build -> ios/www -> XcodeGen -> xcodebuild.
//
//   npm run ipa
//
// Runs on a Mac with Xcode and XcodeGen (brew install xcodegen). GitHub
// Actions runs the same script (.github/workflows/ios.yml).
//
// Unsigned (no signing settings): dist/tessaburg-unsigned.ipa, to sign and
// install with your Apple ID in Sideloadly or AltStore.
//
// Signed: dist/tessaburg.ipa, signed with your Apple Developer account. Give
// it a provisioning profile and, unless the certificate is already in your
// keychain, the certificate:
//   IOS_PROVISIONING_PROFILE   the .mobileprovision file, base64 (or IOS_PROFILE_PATH: its path)
//   IOS_CERTIFICATE_P12        the distribution certificate with its key, .p12, base64
//   IOS_CERTIFICATE_PASSWORD   the .p12's password
// The profile decides what the IPA is for:
//   Ad Hoc       installs straight onto the iPhones listed in the profile
//   App Store    for TestFlight and the App Store
//   Development  for your own registered devices, debuggable
//   Enterprise   for an Apple Developer Enterprise account
// To upload an App Store build to TestFlight, also give an App Store Connect
// API key and set IOS_UPLOAD=yes:
//   ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8 (the .p8 file's text)
// The app's bundle ID comes from the profile (app.gridhaven if the profile is
// a wildcard one, or IOS_BUNDLE_ID).
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, packWeb, run } from './app-web.mjs';

if (process.platform !== 'darwin') {
  console.error('ipa: iOS apps can only be built on a Mac with Xcode. Use the GitHub workflow (.github/workflows/ios.yml) instead.');
  process.exit(1);
}

const env = process.env;
const IOS = join(ROOT, 'ios');
const DIST = join(ROOT, 'dist');
const { version } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const [ma, mi, pa] = version.split('.').map((n) => parseInt(n, 10) || 0);
const code = ma * 10000 + mi * 100 + pa;
// App Store Connect wants a new build number for every upload of a version:
// on GitHub the run number makes each build's unique (10200.7)
const build = env.IOS_BUILD_NUMBER || (env.GITHUB_RUN_NUMBER ? `${code}.${env.GITHUB_RUN_NUMBER}` : String(code));
const out = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], ...opts });
const xml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

packWeb(join(IOS, 'www'));
run('xcodegen', ['generate', '--spec', 'project.yml'], IOS);
mkdirSync(DIST, { recursive: true });
const derived = join(IOS, 'build');
rmSync(derived, { recursive: true, force: true });
const xcode = ['-project', 'Tessaburg.xcodeproj', '-scheme', 'Tessaburg', '-configuration', 'Release',
  '-destination', 'generic/platform=iOS', '-derivedDataPath', derived,
  `MARKETING_VERSION=${version}`, `CURRENT_PROJECT_VERSION=${build}`];

const signed = !!(env.IOS_PROVISIONING_PROFILE || env.IOS_PROFILE_PATH);
if (!signed) unsigned();
else {
  const tmp = mkdtempSync(join(env.RUNNER_TEMP || tmpdir(), 'tessaburg-sign-'));
  const made = { keychain: null };
  try { signedBuild(tmp, made); } finally {
    const kc = made.keychain;
    if (kc) {
      if (kc.before.length) try { run('security', ['list-keychains', '-d', 'user', '-s', ...kc.before]); } catch { /* keep going */ }
      try { run('security', ['delete-keychain', kc.path]); } catch { /* already gone */ }
    }
    rmSync(tmp, { recursive: true, force: true });
  }
}

function unsigned() {
  run('xcodebuild', [...xcode, '-sdk', 'iphoneos',
    'CODE_SIGNING_ALLOWED=NO', 'CODE_SIGNING_REQUIRED=NO', 'CODE_SIGN_IDENTITY=', 'build'], IOS);
  const app = join(derived, 'Build', 'Products', 'Release-iphoneos', 'Tessaburg.app');
  if (!existsSync(app)) { console.error(`ipa: ${app} was not built`); process.exit(1); }
  const pkg = join(derived, 'ipa');
  mkdirSync(join(pkg, 'Payload'), { recursive: true });
  run('cp', ['-R', app, join(pkg, 'Payload')]);
  const dest = join(DIST, 'tessaburg-unsigned.ipa');
  rmSync(dest, { force: true });
  run('zip', ['-qry', dest, 'Payload'], pkg);
  console.log(`ipa: ${dest} (unsigned, version ${version} build ${build})`);
}

// made.keychain: the temporary keychain, for the caller to remove
function signedBuild(tmp, made) {
  // 1. the provisioning profile: what it allows, and where Xcode looks for it
  const profile = join(tmp, 'app.mobileprovision');
  if (env.IOS_PROVISIONING_PROFILE) writeFileSync(profile, Buffer.from(env.IOS_PROVISIONING_PROFILE, 'base64'));
  else copyFileSync(env.IOS_PROFILE_PATH, profile);
  const plist = join(tmp, 'profile.plist');
  writeFileSync(plist, execFileSync('security', ['cms', '-D', '-i', profile]));
  const field = (key) => { try { return out('plutil', ['-extract', key, 'raw', '-o', '-', plist]).trim(); } catch { return undefined; } };
  const has = (key) => { try { out('plutil', ['-extract', key, 'xml1', '-o', '-', plist]); return true; } catch { return false; } };
  const uuid = field('UUID'), name = field('Name'), team = field('TeamIdentifier.0');
  if (!uuid || !team) throw new Error('ipa: that provisioning profile could not be read');
  const appId = (field('Entitlements.application-identifier') || '').replace(/^[^.]+\./, '');
  const bundle = env.IOS_BUNDLE_ID || (appId && !appId.includes('*') ? appId : 'app.gridhaven');
  const method = field('ProvisionsAllDevices') === 'true' ? 'enterprise'
    : has('ProvisionedDevices') ? (field('Entitlements.get-task-allow') === 'true' ? 'debugging' : 'release-testing')
      : 'app-store-connect';
  for (const dir of [join(homedir(), 'Library', 'MobileDevice', 'Provisioning Profiles'),
    join(homedir(), 'Library', 'Developer', 'Xcode', 'UserData', 'Provisioning Profiles')]) {
    mkdirSync(dir, { recursive: true });
    copyFileSync(profile, join(dir, `${uuid}.mobileprovision`));
  }
  console.log(`ipa: profile "${name}" (${method}) for ${bundle}, team ${team}`);

  // 2. the certificate, in a keychain of its own for this build
  let identity = method === 'debugging' ? 'Apple Development' : 'Apple Distribution';
  if (env.IOS_CERTIFICATE_P12) {
    const p12 = join(tmp, 'cert.p12');
    writeFileSync(p12, Buffer.from(env.IOS_CERTIFICATE_P12, 'base64'));
    const path = join(tmp, 'tessaburg-signing.keychain-db');
    const pass = randomBytes(18).toString('base64url');
    const before = [...out('security', ['list-keychains', '-d', 'user']).matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    out('security', ['create-keychain', '-p', pass, path]);
    made.keychain = { path, before };
    out('security', ['set-keychain-settings', '-lut', '21600', path]);
    out('security', ['unlock-keychain', '-p', pass, path]);
    out('security', ['import', p12, '-P', env.IOS_CERTIFICATE_PASSWORD || '', '-A', '-t', 'cert', '-f', 'pkcs12', '-k', path]);
    out('security', ['set-key-partition-list', '-S', 'apple-tool:,apple:,codesign:', '-s', '-k', pass, path]);
    out('security', ['list-keychains', '-d', 'user', '-s', path, ...before]);
    const ids = [...out('security', ['find-identity', '-v', '-p', 'codesigning', path]).matchAll(/\)\s+[0-9A-F]{40}\s+"([^"]+)"/g)].map((m) => m[1]);
    if (!ids.length) throw new Error('ipa: no signing certificate with its private key in that .p12');
    identity = ids.find((i) => i.startsWith(method === 'debugging' ? 'Apple Development' : 'Apple Distribution')) || ids[0];
    console.log(`ipa: signing as "${identity}"`);
  }

  // 3. archive, with the signing settings above every target's own
  const xcconfig = join(tmp, 'signing.xcconfig');
  writeFileSync(xcconfig, [
    'CODE_SIGN_STYLE = Manual',
    `DEVELOPMENT_TEAM = ${team}`,
    `PRODUCT_BUNDLE_IDENTIFIER = ${bundle}`,
    `CODE_SIGN_IDENTITY = ${identity}`,
    `CODE_SIGN_IDENTITY[sdk=iphoneos*] = ${identity}`,
    `PROVISIONING_PROFILE_SPECIFIER = ${uuid}`,
    `PROVISIONING_PROFILE_SPECIFIER[sdk=iphoneos*] = ${uuid}`,
    ...(made.keychain ? [`OTHER_CODE_SIGN_FLAGS = --keychain ${made.keychain.path}`] : []),
    '',
  ].join('\n'));
  const archive = join(derived, 'Tessaburg.xcarchive');
  run('xcodebuild', [...xcode, '-archivePath', archive, '-xcconfig', xcconfig, 'archive'], IOS);

  // 4. export the IPA (and, if asked, send it to TestFlight)
  const options = (destination) => {
    const file = join(tmp, `export-${destination}.plist`);
    writeFileSync(file, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>method</key><string>${method}</string>
  <key>destination</key><string>${destination}</string>
  <key>teamID</key><string>${xml(team)}</string>
  <key>signingStyle</key><string>manual</string>
  <key>signingCertificate</key><string>${xml(identity)}</string>
  <key>provisioningProfiles</key><dict><key>${xml(bundle)}</key><string>${xml(uuid)}</string></dict>
  <key>manageAppVersionAndBuildNumber</key><false/>
</dict></plist>
`);
    return file;
  };
  const exported = join(derived, 'export');
  run('xcodebuild', ['-exportArchive', '-archivePath', archive, '-exportPath', exported, '-exportOptionsPlist', options('export')], IOS);
  const dest = join(DIST, 'tessaburg.ipa');
  copyFileSync(join(exported, 'Tessaburg.ipa'), dest);
  console.log(`ipa: ${dest} (signed for ${method}, version ${version} build ${build})`);

  if (/^(1|yes|true)$/i.test(env.IOS_UPLOAD || '')) {
    if (method !== 'app-store-connect') throw new Error('ipa: TestFlight needs an App Store provisioning profile');
    if (!env.ASC_KEY_ID || !env.ASC_ISSUER_ID || !env.ASC_KEY_P8) throw new Error('ipa: TestFlight upload needs ASC_KEY_ID, ASC_ISSUER_ID and ASC_KEY_P8');
    const key = join(tmp, `AuthKey_${env.ASC_KEY_ID}.p8`);
    writeFileSync(key, `${env.ASC_KEY_P8.trim()}\n`);
    run('xcodebuild', ['-exportArchive', '-archivePath', archive, '-exportPath', join(derived, 'upload'),
      '-exportOptionsPlist', options('upload'), '-allowProvisioningUpdates',
      '-authenticationKeyPath', key, '-authenticationKeyID', env.ASC_KEY_ID, '-authenticationKeyIssuerID', env.ASC_ISSUER_ID], IOS);
    console.log('ipa: uploaded to App Store Connect. It shows in TestFlight once Apple has processed it.');
  }
}
