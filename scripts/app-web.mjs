// The web game packed for the mobile apps (android/, ios/): the built
// single-file page, with the fonts bundled instead of loaded from Google,
// so the apps look the same with no connection.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FONTS = join(ROOT, 'apps', 'fonts');

export function run(cmd, args, cwd = ROOT, env = process.env) {
  execFileSync(cmd, args, { cwd, stdio: 'inherit', env });
}

// Build the game and write it, with its fonts, into dest (emptied first).
export function packWeb(dest) {
  run(process.execPath, [join(ROOT, 'scripts', 'build.mjs')]);
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(join(dest, 'fonts'), { recursive: true });
  let html = readFileSync(join(ROOT, 'dist', 'index.html'), 'utf8');
  const before = html.length;
  html = html.replace(/<link[^>]+fonts\.(googleapis|gstatic)\.com[^>]*>\s*/g, '');
  if (html.length === before) console.warn('app-web: no Google Fonts links found to replace');
  html = html.replace('</head>', '<link rel="stylesheet" href="fonts/fonts.css">\n</head>');
  writeFileSync(join(dest, 'index.html'), html);
  for (const f of readdirSync(FONTS)) copyFileSync(join(FONTS, f), join(dest, 'fonts', f));
}
