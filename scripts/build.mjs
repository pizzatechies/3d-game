// Bundles the game into one self-contained dist/index.html
// (works from a web server or straight from disk).
import * as esbuild from 'esbuild';
import { readFile, writeFile, mkdir, copyFile, readdir } from 'node:fs/promises';

const result = await esbuild.build({
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  write: false,
  legalComments: 'none',
});
const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = await readFile('src/style.css', 'utf8');
let html = await readFile('index.html', 'utf8');
html = html.replace('<link rel="stylesheet" href="src/style.css">', () => `<style>\n${css}</style>`);
html = html.replace('<script src="build/main.js"></script>', () => `<script>${js}</script>`);
// the favicon goes inline, so it shows wherever the one file is opened
const icon = await readFile('public/icon.svg', 'utf8');
html = html.replace('<link rel="icon" href="public/icon.svg" type="image/svg+xml">', () => `<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(icon.trim())}" type="image/svg+xml">`);
await mkdir('dist', { recursive: true });
await writeFile('dist/index.html', html);
// install / offline files for the self-hosted server
for (const f of await readdir('public')) await copyFile(`public/${f}`, `dist/${f}`);
console.log(`dist/index.html  ${(html.length / 1024).toFixed(0)} KB`);
