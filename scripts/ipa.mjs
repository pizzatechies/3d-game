// Build the iPhone/iPad app: web build -> ios/www -> XcodeGen -> xcodebuild
// -> dist/gridhaven-unsigned.ipa
//
//   npm run ipa
//
// Runs on a Mac with Xcode and XcodeGen (brew install xcodegen). The IPA is
// unsigned: sign and install it with your Apple ID using Sideloadly or
// AltStore, or open ios/Gridhaven.xcodeproj in Xcode, pick your team under
// Signing & Capabilities and run it on your phone. GitHub Actions builds the
// same IPA (.github/workflows/ios.yml).
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, packWeb, run } from './app-web.mjs';

if (process.platform !== 'darwin') {
  console.error('ipa: iOS apps can only be built on a Mac with Xcode. Use the GitHub workflow (.github/workflows/ios.yml) instead.');
  process.exit(1);
}

const IOS = join(ROOT, 'ios');
const { version } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const [ma, mi, pa] = version.split('.').map((n) => parseInt(n, 10) || 0);
const build = String(ma * 10000 + mi * 100 + pa);

packWeb(join(IOS, 'www'));
run('xcodegen', ['generate', '--spec', 'project.yml'], IOS);

const derived = join(IOS, 'build');
rmSync(derived, { recursive: true, force: true });
run('xcodebuild', [
  '-project', 'Gridhaven.xcodeproj', '-scheme', 'Gridhaven', '-configuration', 'Release',
  '-sdk', 'iphoneos', '-destination', 'generic/platform=iOS', '-derivedDataPath', derived,
  `MARKETING_VERSION=${version}`, `CURRENT_PROJECT_VERSION=${build}`,
  'CODE_SIGNING_ALLOWED=NO', 'CODE_SIGNING_REQUIRED=NO', 'CODE_SIGN_IDENTITY=', 'build',
], IOS);

const app = join(derived, 'Build', 'Products', 'Release-iphoneos', 'Gridhaven.app');
if (!existsSync(app)) { console.error(`ipa: ${app} was not built`); process.exit(1); }
const pkg = join(derived, 'ipa');
mkdirSync(join(pkg, 'Payload'), { recursive: true });
run('cp', ['-R', app, join(pkg, 'Payload')]);
const dest = join(ROOT, 'dist', 'gridhaven-unsigned.ipa');
rmSync(dest, { force: true });
run('zip', ['-qry', dest, 'Payload'], pkg);
console.log(`ipa: ${dest} (unsigned, version ${version})`);
