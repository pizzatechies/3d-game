// Gridhaven's logo, drawn once here and written out everywhere it shows:
//   public/icon.svg                      favicon and install icon (sky tile)
//   index.html  #ghMark                  the mark alone (top bar, splash)
//   android/…/drawable/ic_launcher_*.xml adaptive icon layers and themed icon
//   android/…/mipmap-*/ic_launcher*.png  icons for Android 7
//   ios/…/AppIcon.appiconset/icon-1024.png
//   public/icon-*.png, apple-touch-icon.png
// The PNGs are drawn with Playwright's Chromium (`node scripts/logo.mjs`);
// pass --no-png to write only the vector files.
//
// The mark: one isometric tile of city, cut out of the ground like a
// diorama: a glass tower, an office block, a red-roofed house and a park,
// with the street grid that gives the game its name running through it.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { ROOT } from './app-web.mjs';

// ---------- drawing the tile ----------
const A = 24, H = A / 2; // half a tile across and down the screen, in drawing units
const P = (x, z, y = 0) => [(x - z) * A, (x + z) * H - y]; // ground (x, z) and height y
const C = {
  grass: '#63c96c', lipL: '#4cb55b', lipR: '#3c9a4c', earthL: '#b07a50', earthR: '#8c5d3c', earthDeep: '#7a4f33',
  road: '#5a6474', roadL: '#4a5361', roadR: '#3d4450', dash: '#fff3c9',
  glassTop: '#b7dcff', glassL: '#3b8fe8', glassR: '#2a6fc6', floorL: '#86bdf6', floorR: '#5592dc',
  roofBox: '#e9eef5', roofBoxL: '#cfd8e3', roofBoxR: '#aab6c5', light: '#ff5a36',
  blockTop: '#ffd979', blockL: '#f4b62c', blockR: '#d1940f', winL: '#4e5f78', winR: '#3c4a60',
  wallL: '#fff5e6', wallR: '#e6d2b1', roof: '#ff5a36', roofBack: '#c9411f', roofEdge: '#e2472a', door: '#8b4a2b', pane: '#7cb7e6',
  leaf: '#2e9e50', leafHi: '#55c46a', trunk: '#7a5034', shade: 'rgba(20,60,30,.28)',
  car: '#ff5a36', carTop: '#ff8a6c', carR: '#d4421f', carGlass: '#2f3a4a',
};

function tile() {
  const S = [];
  const poly = (fill, ...pts) => S.push({ t: 'p', pts, fill });
  const ell = (fill, [cx, cy], rx, ry = rx) => S.push({ t: 'e', c: [cx, cy], rx, ry, fill });
  // a box on the ground, from (x0, z0) to (x1, z1), from height y0 to y1
  const box = (x0, z0, x1, z1, y0, y1, top, left, right) => {
    poly(left, P(x0, z1, y0), P(x1, z1, y0), P(x1, z1, y1), P(x0, z1, y1));
    poly(right, P(x1, z0, y0), P(x1, z1, y0), P(x1, z1, y1), P(x1, z0, y1));
    poly(top, P(x0, z0, y1), P(x1, z0, y1), P(x1, z1, y1), P(x0, z1, y1));
  };
  // a flat patch on one face of a box: along the face from a to b, from height y0 to y1
  const onLeft = (z, a, b, y0, y1, fill) => poly(fill, P(a, z, y0), P(b, z, y0), P(b, z, y1), P(a, z, y1));
  const onRight = (x, a, b, y0, y1, fill) => poly(fill, P(x, a, y0), P(x, b, y0), P(x, b, y1), P(x, a, y1));

  // the ground: grass on top, a strip of turf, then earth
  const T = 11, LIP = 3, w = 0.17;
  poly(C.earthL, P(-1, 1), P(1, 1), P(1, 1, -T), P(-1, 1, -T));
  poly(C.earthR, P(1, -1), P(1, 1), P(1, 1, -T), P(1, -1, -T));
  poly(C.earthDeep, P(-1, 1, -T + 3), P(1, 1, -T + 3), P(1, 1, -T), P(-1, 1, -T));
  poly(C.earthDeep, P(1, -1, -T + 3), P(1, 1, -T + 3), P(1, 1, -T), P(1, -1, -T));
  poly(C.lipL, P(-1, 1), P(1, 1), P(1, 1, -LIP), P(-1, 1, -LIP));
  poly(C.lipR, P(1, -1), P(1, 1), P(1, 1, -LIP), P(1, -1, -LIP));
  onLeft(1, -w, w, -LIP, 0, C.roadL); // the roads run out to the edge
  onRight(1, -w, w, -LIP, 0, C.roadR);
  poly(C.grass, P(-1, -1), P(1, -1), P(1, 1), P(-1, 1));
  // the crossroads
  poly(C.road, P(-1, -w), P(1, -w), P(1, w), P(-1, w));
  poly(C.road, P(-w, -1), P(w, -1), P(w, 1), P(-w, 1));
  const d = 0.022;
  for (const [a, b] of [[-0.92, -0.62], [-0.48, -0.26], [0.26, 0.48], [0.62, 0.92]]) {
    poly(C.dash, P(a, -d), P(b, -d), P(b, d), P(a, d));
    poly(C.dash, P(-d, a), P(d, a), P(d, b), P(-d, b));
  }

  // back: the glass tower, with a plant room and a red light on its mast
  const t0 = -0.84, t1 = -0.36, TH = 44;
  box(t0, t0, t1, t1, 0, TH, C.glassTop, C.glassL, C.glassR);
  for (let y = 7; y < TH - 2; y += 7) {
    onLeft(t1, t0, t1, y, y + 1.7, C.floorL);
    onRight(t1, t0, t1, y, y + 1.7, C.floorR);
  }
  box(-0.7, -0.7, -0.5, -0.5, TH, TH + 4, C.roofBox, C.roofBoxL, C.roofBoxR);
  const [mx, my] = P(-0.6, -0.6, TH + 4);
  poly(C.roofBoxR, [mx - 0.7, my], [mx + 0.7, my], [mx + 0.7, my - 9], [mx - 0.7, my - 9]);
  ell(C.light, [mx, my - 9.5], 2);

  // left: a house with a red gable roof
  const h0 = -0.82, h1 = -0.42, hz0 = 0.4, hz1 = 0.8, HH = 12, R = 10, e = 0.05, hm = (hz0 + hz1) / 2;
  poly(C.roofBack, P(h0 - e, hz0 - e, HH), P(h1 + e, hz0 - e, HH), P(h1 + e, hm, HH + R), P(h0 - e, hm, HH + R));
  poly(C.wallR, P(h1, hz0, 0), P(h1, hz1, 0), P(h1, hz1, HH), P(h1, hm, HH + R), P(h1, hz0, HH));
  poly(C.wallL, P(h0, hz1, 0), P(h1, hz1, 0), P(h1, hz1, HH), P(h0, hz1, HH));
  onLeft(hz1, -0.7, -0.6, 0, 7, C.door);
  onRight(h1, 0.48, 0.62, 4, 9, C.pane);
  poly(C.roof, P(h0 - e, hz1 + e, HH - 1), P(h1 + e, hz1 + e, HH - 1), P(h1 + e, hm, HH + R), P(h0 - e, hm, HH + R));
  poly(C.roofEdge, P(h1 + e, hz1 + e, HH - 1), P(h1 + e, hm, HH + R), P(h1 + e + 0.04, hm, HH + R - 1), P(h1 + e + 0.04, hz1 + e, HH - 2));

  // right: an office block
  const b0 = 0.36, b1 = 0.84, BH = 30;
  box(b0, -b1, b1, -b0, 0, BH, C.blockTop, C.blockL, C.blockR);
  for (const y of [6, 14, 22]) {
    for (const a of [0.42, 0.57, 0.72]) onLeft(-b0, a, a + 0.08, y, y + 4.5, C.winL);
    for (const a of [-0.78, -0.63, -0.48]) onRight(b1, a, a + 0.08, y, y + 4.5, C.winR);
  }

  // a car at the crossing
  box(0.4, 0.03, 0.62, 0.14, 0.6, 4, C.carTop, C.car, C.carR);
  onRight(0.62, 0.05, 0.12, 2.2, 3.6, C.carGlass);

  // front: the park
  for (const [x, z, r, k] of [[0.84, 0.46, 6.5, 11], [0.46, 0.84, 6, 10], [0.84, 0.84, 7.5, 12]]) {
    const [gx, gy] = P(x, z);
    ell(C.shade, [gx + 1.5, gy + 0.5], r * 0.95, r * 0.45);
    poly(C.trunk, [gx - 1.1, gy], [gx + 1.1, gy], [gx + 1.1, gy - k + r * 0.5], [gx - 1.1, gy - k + r * 0.5]);
    ell(C.leaf, [gx, gy - k], r);
    ell(C.leafHi, [gx - r * 0.3, gy - k - r * 0.3], r * 0.5);
  }
  return S;
}

// ---------- fitting and writing ----------
const fmt = (n) => +n.toFixed(2);
function bounds(S) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of S) {
    const pts = s.t === 'p' ? s.pts : [[s.c[0] - s.rx, s.c[1] - s.ry], [s.c[0] + s.rx, s.c[1] + s.ry]];
    for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  }
  return { x0, y0, x1, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}
// the farthest any point lies from (cx, cy)
function reach(S, cx, cy) {
  let r = 0;
  for (const s of S) {
    if (s.t === 'p') for (const [x, y] of s.pts) r = Math.max(r, Math.hypot(x - cx, y - cy));
    else r = Math.max(r, Math.hypot(Math.abs(s.c[0] - cx) + s.rx, Math.abs(s.c[1] - cy) + s.ry));
  }
  return r;
}
// place the drawing: its box's centre at (ox, oy), k units per drawing unit
function place(S, k, ox, oy) {
  const b = bounds(S);
  const m = ([x, y]) => [ox + (x - b.cx) * k, oy + (y - b.cy) * k];
  return S.map((s) => (s.t === 'p' ? { ...s, pts: s.pts.map(m) } : { ...s, c: m(s.c), rx: s.rx * k, ry: s.ry * k }));
}
const pathOf = (s) => (s.t === 'p'
  ? `M${s.pts.map(([x, y]) => `${fmt(x)} ${fmt(y)}`).join('L')}Z`
  : `M${fmt(s.c[0] - s.rx)} ${fmt(s.c[1])}a${fmt(s.rx)} ${fmt(s.ry)} 0 1 0 ${fmt(2 * s.rx)} 0a${fmt(s.rx)} ${fmt(s.ry)} 0 1 0 ${fmt(-2 * s.rx)} 0Z`);

// SVG: one path per colour run, in painting order
function svgPaths(S) {
  const out = [];
  for (const s of S) {
    const last = out[out.length - 1];
    if (last && last.fill === s.fill) last.d += pathOf(s);
    else out.push({ fill: s.fill, d: pathOf(s) });
  }
  return out.map(({ fill, d }) => {
    const m = /^rgba\((.+),\s*([\d.]+)\)$/.exec(fill);
    return m ? `<path fill="rgb(${m[1]})" fill-opacity="${m[2]}" d="${d}"/>` : `<path fill="${fill}" d="${d}"/>`;
  }).join('');
}

// the sky behind the tile: soft gradient, sun and a cloud (in a 0..size square)
function skySvg(size, id) {
  const u = size / 128;
  const cloud = [[92, 34, 9], [102, 30, 11], [112, 35, 8], [101, 38, 9]].map(([x, y, r]) => `<circle cx="${fmt(x * u)}" cy="${fmt(y * u)}" r="${fmt(r * u)}"/>`).join('');
  return `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7cc6ff"/><stop offset="1" stop-color="#e3f5ff"/></linearGradient></defs>`
    + `<circle cx="${fmt(30 * u)}" cy="${fmt(32 * u)}" r="${fmt(17 * u)}" fill="#fff4c2" fill-opacity=".55"/><circle cx="${fmt(30 * u)}" cy="${fmt(32 * u)}" r="${fmt(11 * u)}" fill="#ffd45e"/>`
    + `<g fill="#fff" fill-opacity=".92">${cloud}</g>`;
}

const base = tile();
const B = bounds(base);

// the mark alone, for the top bar and the splash: a square viewBox around it
function markSymbol() {
  const side = Math.max(B.x1 - B.x0, B.y1 - B.y0) + 2;
  const S = place(base, 1, side / 2, side / 2);
  return { viewBox: `0 0 ${fmt(side)} ${fmt(side)}`, body: svgPaths(S) };
}

// the full icon on a sky tile; rounded: corner radius (of 128), or 0 for a square;
// fill: how much of the height the tile takes
function iconSvgFull(rounded = 28, size = 128, fill = 92 / 128) {
  const k = ((fill * 128) / (B.y1 - B.y0)) * (size / 128);
  const S = place(base, k, size / 2, size * 0.555);
  const sky = skySvg(size, 'ghSky');
  const [defs, rest] = [sky.slice(0, sky.indexOf('</defs>') + 7), sky.slice(sky.indexOf('</defs>') + 7)];
  const r = rounded * (size / 128);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}">${defs}`
    + `<rect width="${size}" height="${size}"${r ? ` rx="${fmt(r)}"` : ''} fill="url(#ghSky)"/>${rest}${svgPaths(S)}</svg>`;
}

// ---------- Android vector drawables ----------
const vdHead = () => `<?xml version="1.0" encoding="utf-8"?>\n<vector xmlns:android="http://schemas.android.com/apk/res/android"`;
function vdPaths(S, mono = false) {
  return S.map((s) => {
    const m = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/.exec(s.fill);
    const col = mono ? '#FFFFFFFF' : m ? `#${[m[1], m[2], m[3]].map((v) => (+v).toString(16).padStart(2, '0')).join('')}` : s.fill;
    const alpha = m && !mono ? ` android:fillAlpha="${m[4]}"` : '';
    return `    <path android:fillColor="${col}"${alpha} android:pathData="${pathOf(s)}" />`;
  }).join('\n');
}
// the tile inside the adaptive icon's safe circle (diameter 66 of 108)
function vdForeground() {
  const k = 30 / reach(base, B.cx, B.cy);
  const S = place(base, k, 54, 55);
  return `${vdHead()}\n    android:width="108dp" android:height="108dp"\n    android:viewportWidth="108" android:viewportHeight="108">\n${vdPaths(S)}\n</vector>\n`;
}
function vdBackground() {
  const u = 108 / 128;
  const circle = (x, y, r) => `M${fmt((x - r) * u)} ${fmt(y * u)}a${fmt(r * u)} ${fmt(r * u)} 0 1 0 ${fmt(2 * r * u)} 0a${fmt(r * u)} ${fmt(r * u)} 0 1 0 ${fmt(-2 * r * u)} 0Z`;
  const cloud = [[92, 34, 9], [102, 30, 11], [112, 35, 8], [101, 38, 9]].map(([x, y, r]) => circle(x - 12, y + 8, r)).join('');
  return `${vdHead()}\n    xmlns:aapt="http://schemas.android.com/aapt"\n    android:width="108dp" android:height="108dp"\n    android:viewportWidth="108" android:viewportHeight="108">
    <path android:pathData="M0 0H108V108H0Z">
        <aapt:attr name="android:fillColor">
            <gradient android:type="linear" android:startX="0" android:startY="0" android:endX="0" android:endY="108">
                <item android:offset="0" android:color="#FF7CC6FF" />
                <item android:offset="1" android:color="#FFE3F5FF" />
            </gradient>
        </aapt:attr>
    </path>
    <path android:fillColor="#FFF4C2" android:fillAlpha="0.55" android:pathData="${circle(43, 42, 17)}" />
    <path android:fillColor="#FFD45E" android:pathData="${circle(43, 42, 11)}" />
    <path android:fillColor="#FFFFFF" android:fillAlpha="0.92" android:pathData="${cloud}" />
</vector>\n`;
}
// themed icons use only the shape: the faces, with thin gaps between them
function inset(pts, g) {
  const n = pts.length;
  let area = 0;
  for (let i = 0; i < n; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % n]; area += x1 * y2 - x2 * y1; }
  const sgn = area > 0 ? 1 : -1;
  const lines = pts.map(([x1, y1], i) => {
    const [x2, y2] = pts[(i + 1) % n];
    const L = Math.hypot(x2 - x1, y2 - y1) || 1;
    const nx = (-(y2 - y1) / L) * sgn, ny = ((x2 - x1) / L) * sgn; // inward normal
    return [x1 + nx * g, y1 + ny * g, x2 - x1, y2 - y1];
  });
  return lines.map((l, i) => {
    const p = lines[(i - 1 + n) % n];
    const den = p[2] * l[3] - p[3] * l[2];
    if (Math.abs(den) < 1e-9) return [l[0], l[1]];
    const t = ((l[0] - p[0]) * l[3] - (l[1] - p[1]) * l[2]) / den;
    return [p[0] + p[2] * t, p[1] + p[3] * t];
  });
}
function vdMonochrome() {
  const k = 30 / reach(base, B.cx, B.cy);
  const keep = base.filter((s) => s.fill !== C.shade && s.fill !== C.dash && s.fill !== C.floorL && s.fill !== C.floorR);
  const S = place(keep, k, 54, 55).map((s) => (s.t === 'p' && s.pts.length > 2 ? { ...s, pts: inset(s.pts, 1) } : s));
  return `${vdHead()}\n    android:width="108dp" android:height="108dp"\n    android:viewportWidth="108" android:viewportHeight="108">\n${vdPaths(S, true)}\n</vector>\n`;
}

// ---------- write ----------
const res = join(ROOT, 'android', 'app', 'src', 'main', 'res');
const mark = markSymbol();
const icon = iconSvgFull(28);
writeFileSync(join(ROOT, 'public', 'icon.svg'), `${icon}\n`);
writeFileSync(join(res, 'drawable', 'ic_launcher_foreground.xml'), vdForeground());
writeFileSync(join(res, 'drawable', 'ic_launcher_background.xml'), vdBackground());
writeFileSync(join(res, 'drawable', 'ic_launcher_monochrome.xml'), vdMonochrome());

// the page carries the mark once, as a symbol the top bar and splash both use
const idx = join(ROOT, 'index.html');
const html = readFileSync(idx, 'utf8');
const sym = `<!--logo--><symbol id="ghMark" viewBox="${mark.viewBox}">${mark.body}</symbol><!--/logo-->`;
const re = /<!--logo-->[\s\S]*?<!--\/logo-->/;
if (!re.test(html)) throw new Error('index.html has no <!--logo--> marker');
writeFileSync(idx, html.replace(re, () => sym));
console.log(`logo: mark ${(mark.body.length / 1024).toFixed(1)} KB, icon ${(icon.length / 1024).toFixed(1)} KB`);

if (!process.argv.includes('--no-png')) {
  let chromium;
  try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch {
    console.warn('logo: Playwright not found, PNG icons left as they are');
    process.exit(0);
  }
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const shot = async (svg, size, file, { round = false, transparent = false } = {}) => {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${size}" height="${size}" style="display:block${round ? ';clip-path:circle(50%)' : ''}" `)}</body></html>`);
    mkdirSync(join(file, '..'), { recursive: true });
    await page.screenshot({ path: file, omitBackground: transparent, clip: { x: 0, y: 0, width: size, height: size } });
  };
  for (const [dir, px] of [['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]]) {
    await shot(iconSvgFull(22), px, join(res, `mipmap-${dir}`, 'ic_launcher.png'), { transparent: true });
    await shot(iconSvgFull(0), px, join(res, `mipmap-${dir}`, 'ic_launcher_round.png'), { transparent: true, round: true });
  }
  await shot(iconSvgFull(0), 1024, join(ROOT, 'ios', 'Gridhaven', 'Assets.xcassets', 'AppIcon.appiconset', 'icon-1024.png'));
  await shot(iconSvgFull(0), 180, join(ROOT, 'public', 'apple-touch-icon.png'));
  await shot(iconSvgFull(28), 192, join(ROOT, 'public', 'icon-192.png'), { transparent: true });
  await shot(iconSvgFull(28), 512, join(ROOT, 'public', 'icon-512.png'), { transparent: true });
  await shot(iconSvgFull(0, 128, 0.62), 512, join(ROOT, 'public', 'icon-maskable-512.png'));
  await browser.close();
  console.log('logo: PNG icons written');
}
