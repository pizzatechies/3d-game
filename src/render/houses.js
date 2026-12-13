// Detached houses for low-density residential lots. Six styles, each on its
// own landscaped lot: colonial, ranch, craftsman bungalow, Cape Cod, modern
// and Mediterranean. Scale: 1 tile = 25 m, so a storey is 0.125 and a car 0.18.
// Each house comes in two versions built from the same choices: the detailed
// one for close views and a light one (lo) for the rest of the city.
import * as THREE from 'three';
import { Kit, SURF, LAMP, GLASS_DAY } from './kit.js';

const G = 0.022; // lawn height (covers the lot plate)
const FND = 0.02; // visible foundation
const B0 = G + FND; // ground-floor level
const ST = 0.125; // storey height

const SIDING = ['#eeece4', '#c9ced1', '#9fb0bd', '#a8b39a', '#e7d9ae', '#3e4b5c', '#d9cdb8', '#b7c2c9', '#8f9a86'];
const CRAFT_SIDING = ['#7f8f6a', '#8a7a5e', '#6f8190', '#a39a7a', '#5d6b57', '#9b6f4e'];
const BRICKS = ['#9c4f3a', '#a8654b', '#7d4536', '#b77a5c', '#8e5442'];
const STUCCO = ['#eadcc0', '#f0e6d4', '#e3c9a4', '#d9b48f', '#efe3cf'];
const SHINGLES = ['#4b4b4d', '#5d5248', '#6e7173', '#3c4350', '#55493f', '#7a776f'];
const TILES = ['#b5583a', '#a4512f', '#c06a45', '#9e4a2f'];
const DOORS = ['#7a2621', '#1f2f45', '#2a2a2c', '#6b4a35', '#2f4a39', '#8c6a3f', '#c9a44a'];
const SHUTTERS = ['#2a2d31', '#26364a', '#33463a', '#5a2724', '#3d3a35'];
const CARS = ['#e8e8e6', '#b9bcc0', '#2b2d31', '#1f3352', '#8e1f1f', '#6b6e73', '#3d4f3a', '#d8d2c2'];
const FOLIAGE = ['#4d7a34', '#5a8a3c', '#3f6b2e', '#628f3d', '#557d3a'];
const BLOOMS = ['#c98aa6', '#7d8fc4', '#e7e2da', '#d2685a', '#b7a1d6'];
const FENCES = ['#a07d58', '#8f8a80', '#7a5c42', '#f1efe8'];
const TRIM = '#f3f1ea';
const LAWN = '#6a9a45';
const CONC = '#bdb8ae';
const ASPH = '#4d4e50';
const FOUND = '#a7a297';
const TRUNK = '#5e4532';
const MULCH = '#5a3d2b';

const pick = (arr, r) => arr[Math.floor(r() * arr.length) % arr.length];
const shade = (hex, f) => '#' + new THREE.Color(hex).multiplyScalar(f).getHexString();

// ---------- placement on a body's faces ----------
// side 0 = front (+z), 1 = right (+x), 2 = back, 3 = left; u runs left to right
// as seen from outside; eps pushes the point out from the wall.
function facePos(b, s, u, eps) {
  const half = (s % 2 === 0 ? b.d : b.w) / 2 + eps;
  const ry = s * Math.PI / 2;
  const c = Math.cos(ry), sn = Math.sin(ry);
  return { x: b.x + u * c + half * sn, z: b.z - u * sn + half * c, ry };
}

function window_(k, b, s, u, y, w, h, o, lo) {
  const glass = facePos(b, s, u, lo ? 0.002 : 0.0075);
  k.plane(w, h, glass.x, y, glass.z, GLASS_DAY, glass.ry, o.panes ?? SURF.PANES);
  if (lo) return;
  const f = facePos(b, s, u, 0.003);
  k.cbox(w + 0.012, h + 0.012, 0.006, f.x, y, f.z, o.trim, 0, f.ry);
  if (o.sill !== false) {
    const sl = facePos(b, s, u, 0.007);
    k.cbox(w + 0.02, 0.005, 0.012, sl.x, y - h / 2 - 0.0085, sl.z, o.trim, 0, f.ry);
  }
  if (o.shutter) {
    const sw = w * 0.42;
    for (const side of [-1, 1]) {
      const sp = facePos(b, s, u + side * (w / 2 + 0.007 + sw / 2), 0.003);
      k.with(SURF.SIDING, () => k.cbox(sw, h + 0.01, 0.004, sp.x, y, sp.z, o.shutter, 0, f.ry));
    }
  }
}

function windows(k, b, s, us, y, w, h, o, lo) {
  for (const u of us) window_(k, b, s, u, y, w, h, o, lo);
}

function door(k, b, s, u, color, o, lo) {
  const w = 0.04, h = 0.086, y0 = b.y;
  const p = facePos(b, s, u, lo ? 0.002 : 0.0065);
  k.plane(w, h, p.x, y0 + h / 2, p.z, color, p.ry, SURF.DOOR);
  if (lo) return;
  const f = facePos(b, s, u, 0.003);
  k.cbox(w + 0.014, h + 0.008, 0.006, f.x, y0 + (h + 0.008) / 2, f.z, o.trim, 0, f.ry);
  if (o.step !== false) {
    const st = facePos(b, s, u, 0.016);
    k.with(SURF.CONCRETE, () => k.cbox(w + 0.03, y0 - G, 0.03, st.x, G + (y0 - G) / 2, st.z, CONC, 0, st.ry));
  }
  const lp = facePos(b, s, u + w / 2 + 0.016, 0.004);
  k.cbox(0.007, 0.011, 0.005, lp.x, y0 + 0.068, lp.z, LAMP, 0, lp.ry);
}

function garageDoor(k, b, s, u, w, h, color, o, lo) {
  const p = facePos(b, s, u, lo ? 0.002 : 0.0065);
  k.plane(w, h, p.x, b.y - FND + h / 2, p.z, color, p.ry, SURF.GARAGE);
  if (lo) return;
  const f = facePos(b, s, u, 0.003);
  k.cbox(w + 0.014, h + 0.007, 0.006, f.x, b.y - FND + (h + 0.007) / 2, f.z, o.trim, 0, f.ry);
  const lp = facePos(b, s, u + w / 2 + 0.016, 0.004);
  k.cbox(0.007, 0.011, 0.005, lp.x, b.y - FND + h + 0.012, lp.z, LAMP, 0, lp.ry);
}

// ---------- structure ----------
function walls(k, b, color, surf) {
  k.with(surf, () => k.box(b.w, b.h, b.d, b.x, b.y, b.z, color));
}

function foundation(k, b, color = FOUND, surf = SURF.CONCRETE) {
  k.with(surf, () => k.box(b.w + 0.01, b.y - G + 0.003, b.d + 0.01, b.x, G - 0.003, b.z, color));
}

// Gable roof with real overhangs: gable ends in the wall material, roof slabs
// with thickness, fascia and rake boards. Ridge along x unless alongZ.
function gableRoof(k, o, lo) {
  k.xform(o.alongZ ? Math.PI / 2 : 0, o.x, o.y, o.z, () => {
    const W = o.alongZ ? o.d : o.w, D = o.alongZ ? o.w : o.d;
    const b = D / 2, h = o.h, L = Math.hypot(b, h), th = Math.atan2(h, b), t = 0.008;
    const len = L + o.oe, Wr = W + 2 * o.ov;
    k.with(o.wallSurf ?? SURF.NONE, () => {
      k.tri([W / 2, 0, b], [W / 2, 0, -b], [W / 2, h, 0], o.wall);
      k.tri([-W / 2, 0, -b], [-W / 2, 0, b], [-W / 2, h, 0], o.wall);
    });
    k.with(o.roofSurf ?? SURF.SHINGLE, () => {
      for (const sg of [1, -1]) {
        const sc = len / 2;
        k.cbox(Wr, t, len, 0, h - (h / L) * sc + (b / L) * t / 2, sg * ((b / L) * sc + (h / L) * t / 2), o.color, sg * th);
      }
    });
    if (lo) return;
    k.cbox(Wr + 0.002, 0.008, 0.018, 0, h + t * 0.75, 0, shade(o.color, 0.85));
    for (const sg of [1, -1]) {
      const ey = h - (h / L) * len, ez = sg * (b / L) * len;
      k.cbox(Wr + 0.004, 0.016, 0.005, 0, ey - 0.003, ez, o.trim);
      for (const sx of [1, -1]) {
        k.cbox(0.005, 0.016, len, sx * (Wr / 2 + 0.002), h - (h / L) * len / 2 - 0.004, sg * (b / L) * len / 2, o.trim, sg * th);
      }
    }
  });
}

// Hip roof with a ridge (or a point on a square plan), soffit and fascia.
function hipRoof(k, o, lo) {
  const alongZ = o.d > o.w;
  k.xform(alongZ ? Math.PI / 2 : 0, o.x, o.y, o.z, () => {
    const w0 = alongZ ? o.d : o.w, d0 = alongZ ? o.w : o.d;
    const W = w0 + 2 * o.ov, D = d0 + 2 * o.ov;
    const a = W / 2, b = D / 2, rx = Math.max(0, a - b);
    const y0 = -o.ov * o.h / (d0 / 2), h = o.h;
    const A = [-a, y0, b], B = [a, y0, b], C = [a, y0, -b], Dd = [-a, y0, -b], R1 = [-rx, h, 0], R2 = [rx, h, 0];
    k.with(o.roofSurf ?? SURF.SHINGLE, () => {
      k.quad(A, B, R2, R1, o.color);
      k.quad(C, Dd, R1, R2, o.color);
      k.tri(B, C, R2, o.color);
      k.tri(Dd, A, R1, o.color);
    });
    k.quad(A, Dd, C, B, shade(o.trim, 0.8));
    if (lo) return;
    k.cbox(W + 0.004, 0.014, 0.005, 0, y0 - 0.006, b, o.trim);
    k.cbox(W + 0.004, 0.014, 0.005, 0, y0 - 0.006, -b, o.trim);
    k.cbox(0.005, 0.014, D, a, y0 - 0.006, 0, o.trim);
    k.cbox(0.005, 0.014, D, -a, y0 - 0.006, 0, o.trim);
  });
}

// Flat roof slab with a coping edge.
function flatRoof(k, x, z, w, d, y, color, edge, lo) {
  k.with(SURF.ASPHALT, () => k.box(w, 0.012, d, x, y, z, color));
  if (lo) return;
  k.box(w + 0.006, 0.006, 0.006, x, y + 0.012, z + d / 2, edge);
  k.box(w + 0.006, 0.006, 0.006, x, y + 0.012, z - d / 2, edge);
  k.box(0.006, 0.006, d, x + w / 2, y + 0.012, z, edge);
  k.box(0.006, 0.006, d, x - w / 2, y + 0.012, z, edge);
}

function chimney(k, x, z, y0, top, w, d, brick, lo) {
  k.with(SURF.BRICK, () => k.box(w, top - y0, d, x, y0, z, brick));
  if (lo) return;
  k.with(SURF.CONCRETE, () => k.box(w + 0.008, 0.006, d + 0.008, x, top, z, '#8d8a84'));
  k.box(w * 0.4, 0.014, d * 0.35, x, top + 0.006, z, '#3a3a3a');
}

// ---------- landscaping ----------
function lawn(k) {
  k.ground(0.97, 0.97, 0, G, 0, LAWN, SURF.LAWN);
}

function pave(k, x0, x1, z0, z1, color, surf, lift = 0.004) {
  k.ground(Math.abs(x1 - x0), Math.abs(z1 - z0), (x0 + x1) / 2, G + lift, (z0 + z1) / 2, color, surf);
}

function tree(k, r, x, z, c, s, lo) {
  const h = (0.12 + (Math.abs(Math.sin(x * 127.1 + z * 311.7)) * 43758.5453 % 1) * 0.05) * s;
  k.cyl(0.007 * s, 0.011 * s, h + 0.03 * s, x, G, z, TRUNK, lo ? 4 : 5);
  k.with(SURF.FOLIAGE, () => {
    if (lo) { k.blob(0.1 * s, x, G + h + 0.05 * s, z, c, 0.85, 6); return; }
    k.blob(0.088 * s, x, G + h + 0.06 * s, z, c, 0.85, 8);
    k.blob(0.066 * s, x + 0.055 * s, G + h + 0.025 * s, z + 0.03 * s, shade(c, 1.07), 0.9, 7);
    k.blob(0.062 * s, x - 0.05 * s, G + h + 0.03 * s, z - 0.035 * s, shade(c, 0.9), 0.9, 7);
  });
}

function conifer(k, x, z, s, lo) {
  const c = '#2f5634';
  k.cyl(0.006 * s, 0.009 * s, 0.04 * s, x, G, z, TRUNK, 4);
  k.with(SURF.FOLIAGE, () => {
    if (lo) { k.cone(0.07 * s, 0.3 * s, x, G + 0.025 * s, z, c, 6); return; }
    k.cone(0.075 * s, 0.16 * s, x, G + 0.03 * s, z, c, 8);
    k.cone(0.06 * s, 0.14 * s, x, G + 0.11 * s, z, shade(c, 1.06), 8);
    k.cone(0.042 * s, 0.12 * s, x, G + 0.19 * s, z, shade(c, 1.12), 7);
  });
}

function cypress(k, x, z, s) {
  k.with(SURF.FOLIAGE, () => k.blob(0.03 * s, x, G + 0.11 * s, z, '#3b5a3a', 4.2, 6));
}

function shrub(k, x, z, rad, color) {
  k.with(SURF.FOLIAGE, () => k.blob(rad, x, G + rad * 0.55, z, color, 0.8, 6));
}

// Foundation planting along a face: mulch bed and a row of shrubs.
function bed(k, r, x0, x1, z, depth, spec, lo, skip = []) {
  let from = x0;
  for (const [a, b] of [...skip, [x1, x1]]) {
    if (a - from > 0.01) k.ground(a - from, depth, (from + a) / 2, G + 0.003, z, MULCH, SURF.MULCH);
    from = Math.max(from, b);
  }
  if (lo) return;
  const n = Math.max(2, Math.round((x1 - x0) / 0.06));
  for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) * (x1 - x0) / n;
    if (skip.some(([a, b]) => x > a && x < b)) continue;
    const bloom = spec.bloom && i % 2 === 1;
    shrub(k, x, z, 0.016 + r() * 0.008, bloom ? spec.bloom : shade(spec.hedge, 0.9 + r() * 0.2));
  }
}

function fence(k, spec, zSide, lo) {
  if (!spec.fence || lo) return;
  const c = spec.fenceCol, h = 0.05, e = 0.475;
  k.with(SURF.WOOD, () => {
    k.box(2 * e, h, 0.006, 0, G, -e, c);
    k.box(0.006, h, zSide + e, -e, G, (zSide - e) / 2, c);
    k.box(0.006, h, zSide + e, e, G, (zSide - e) / 2, c);
  });
}

function picket(k, x0, x1, z, gap, lo) {
  if (lo) return;
  k.with(SURF.BATTEN, () => {
    const parts = gap ? [[x0, gap[0]], [gap[1], x1]] : [[x0, x1]];
    for (const [a, b] of parts) if (b - a > 0.01) k.box(b - a, 0.032, 0.005, (a + b) / 2, G, z, '#f2f0ea');
  });
}

function mailbox(k, x, z, lo) {
  if (lo) return;
  k.box(0.005, 0.045, 0.005, x, G, z, '#4a3c30');
  k.box(0.012, 0.012, 0.022, x, G + 0.045, z, '#2b2d30');
}

function pathLights(k, x, z0, z1, lo) {
  if (lo) return;
  for (let z = z0; z < z1; z += 0.09) k.box(0.004, 0.012, 0.004, x, G, z, LAMP);
}

function parkedCar(k, x, z, ry, color, lo) {
  k.xform(ry, x, G, z, () => {
    k.cbox(0.082, 0.03, 0.18, 0, 0.026, 0, color);
    k.cbox(0.072, 0.03, 0.094, 0, 0.055, -0.012, color);
    if (lo) return;
    k.cbox(0.074, 0.019, 0.1, 0, 0.054, -0.012, '#26303a');
    for (const [wx, wz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      const g = new THREE.CylinderGeometry(0.016, 0.016, 0.012, 8);
      g.rotateZ(Math.PI / 2);
      g.translate(wx * 0.037, 0.016, wz * 0.056);
      k.add(g, '#1d1f22');
    }
    k.cbox(0.016, 0.008, 0.003, -0.026, 0.032, 0.0905, '#e9e6da');
    k.cbox(0.016, 0.008, 0.003, 0.026, 0.032, 0.0905, '#e9e6da');
    k.cbox(0.016, 0.008, 0.003, -0.027, 0.034, -0.0905, '#7d1a16');
    k.cbox(0.016, 0.008, 0.003, 0.027, 0.034, -0.0905, '#7d1a16');
  });
}

// ---------- styles ----------
function colonial(k, s, lo) {
  const b = { x: -0.05, z: -0.07, w: 0.44, d: 0.28, y: B0, h: 2 * ST };
  const zf = b.z + b.d / 2;
  const wall = s.brickWalls ? s.brick : s.siding;
  const wallSurf = s.brickWalls ? SURF.BRICK : SURF.SIDING;
  const o = { trim: s.trim, shutter: s.shutter, panes: SURF.PANES };
  lawn(k);
  foundation(k, b);
  walls(k, b, wall, wallSurf);
  if (!lo) k.box(b.w + 0.004, 0.008, b.d + 0.004, b.x, B0 + ST - 0.004, b.z, s.trim); // band between floors
  gableRoof(k, { x: b.x, z: b.z, w: b.w, d: b.d, y: B0 + b.h, h: 0.12, ov: 0.016, oe: 0.022, color: s.shingle, trim: s.trim, wall, wallSurf }, lo);
  chimney(k, b.x - b.w / 2 - 0.02, b.z, G, B0 + b.h + 0.16, 0.04, 0.065, s.brick, lo);
  // front: five bays, door in the middle under a portico
  windows(k, b, 0, [-0.175, -0.09, 0.09, 0.175], B0 + 0.07, 0.042, 0.062, o, lo);
  windows(k, b, 0, [-0.175, -0.09, 0, 0.09, 0.175], B0 + ST + 0.068, 0.042, 0.062, o, lo);
  door(k, b, 0, 0, s.door, { trim: s.trim, step: false }, lo);
  k.with(SURF.CONCRETE, () => k.box(0.12, B0 - G, 0.06, b.x, G, zf + 0.03, CONC));
  if (!lo) {
    for (const u of [-0.042, 0.042]) k.cyl(0.0055, 0.0065, 0.104, b.x + u, B0, zf + 0.05, s.trim, 8);
    gableRoof(k, { x: b.x, z: zf + 0.03, w: 0.11, d: 0.06, y: B0 + 0.104, h: 0.032, ov: 0.004, oe: 0.006, color: s.shingle, trim: s.trim, wall: s.trim, alongZ: true }, lo);
  }
  const plain = { trim: s.trim, panes: SURF.PANES };
  for (const side of [1, 3]) {
    windows(k, b, side, [0.05], B0 + 0.07, 0.042, 0.062, plain, lo);
    windows(k, b, side, [0.05], B0 + ST + 0.068, 0.042, 0.062, plain, lo);
  }
  windows(k, b, 2, [-0.12, 0.12], B0 + 0.07, 0.042, 0.062, plain, lo);
  windows(k, b, 2, [-0.12, 0, 0.12], B0 + ST + 0.068, 0.042, 0.062, plain, lo);
  // lot
  pave(k, 0.25, 0.43, -0.2, 0.485, s.drive, s.driveSurf);
  pave(k, b.x - 0.025, b.x + 0.025, zf + 0.06, 0.485, s.path, SURF.PAVERS, 0.004);
  bed(k, s.r, b.x - b.w / 2, b.x + b.w / 2, zf + 0.03, 0.045, s, lo, [[b.x - 0.07, b.x + 0.07]]);
  pathLights(k, b.x + 0.035, zf + 0.12, 0.47, lo);
  if (s.car) parkedCar(k, 0.34, 0.08, 0, s.car, lo);
  if (s.conifer) conifer(k, -0.36, 0.32, 1, lo); else tree(k, s.r, -0.34, 0.3, s.leaf, 1.05, lo);
  if (s.backTree) tree(k, s.r, 0.3, -0.36, shade(s.leaf, 0.95), 1.15, lo);
  fence(k, s, -0.2, lo);
  mailbox(k, 0.23, 0.455, lo);
}

function ranch(k, s, lo) {
  const m = { x: -0.1, z: -0.05, w: 0.36, d: 0.26, y: B0, h: ST + 0.01 };
  const g = { x: 0.19, z: -0.03, w: 0.22, d: 0.3, y: B0, h: ST };
  const zf = m.z + m.d / 2, zg = g.z + g.d / 2;
  const wall = s.brickWalls ? s.brick : s.siding;
  const wallSurf = s.brickWalls ? SURF.BRICK : SURF.SIDING;
  lawn(k);
  foundation(k, m);
  foundation(k, g);
  walls(k, m, wall, wallSurf);
  walls(k, g, wall, wallSurf);
  if (!s.brickWalls && !lo) k.with(SURF.BRICK, () => k.box(m.w + 0.006, 0.042, 0.006, m.x, B0, zf, s.brick)); // brick wainscot
  hipRoof(k, { x: m.x, z: m.z, w: m.w, d: m.d, y: B0 + m.h, h: 0.08, ov: 0.022, color: s.shingle, trim: s.trim }, lo);
  hipRoof(k, { x: g.x, z: g.z, w: g.w, d: g.d, y: B0 + g.h, h: 0.075, ov: 0.02, color: s.shingle, trim: s.trim }, lo);
  chimney(k, m.x - 0.08, m.z - 0.04, B0 + m.h - 0.02, B0 + m.h + 0.12, 0.036, 0.05, s.brick, lo);
  const o = { trim: s.trim, panes: SURF.PANES };
  window_(k, m, 0, -0.1, B0 + 0.068, 0.1, 0.062, { trim: s.trim, panes: SURF.GLASS }, lo);
  window_(k, m, 0, 0.125, B0 + 0.07, 0.044, 0.058, { ...o, shutter: s.shutter }, lo);
  door(k, m, 0, 0.035, s.door, { trim: s.trim }, lo);
  garageDoor(k, g, 0, 0, 0.17, 0.088, s.garage, { trim: s.trim }, lo);
  windows(k, m, 3, [-0.06, 0.06], B0 + 0.07, 0.044, 0.058, o, lo);
  windows(k, m, 2, [-0.12, 0, 0.12], B0 + 0.07, 0.044, 0.058, o, lo);
  window_(k, g, 1, 0, B0 + 0.07, 0.044, 0.05, o, lo);
  // lot
  pave(k, g.x - 0.11, g.x + 0.11, zg, 0.485, s.drive, s.driveSurf, 0.005);
  pave(k, m.x + 0.012, m.x + 0.058, zf + 0.03, zf + 0.1, s.path, SURF.PAVERS);
  pave(k, m.x + 0.058, g.x - 0.11, zf + 0.055, zf + 0.1, s.path, SURF.PAVERS);
  bed(k, s.r, m.x - m.w / 2, m.x + 0.01, zf + 0.03, 0.045, s, lo);
  if (s.car) parkedCar(k, g.x - 0.045, 0.3, 0, s.car, lo);
  if (s.conifer) conifer(k, -0.34, 0.34, 0.9, lo); else tree(k, s.r, -0.3, 0.33, s.leaf, 1, lo);
  if (s.backTree) tree(k, s.r, -0.3, -0.36, shade(s.leaf, 0.92), 1.2, lo);
  fence(k, s, -0.18, lo);
  mailbox(k, g.x - 0.13, 0.455, lo);
}

function craftsman(k, s, lo) {
  const b = { x: -0.06, z: -0.1, w: 0.32, d: 0.36, y: B0, h: ST + 0.015 };
  const zf = b.z + b.d / 2;
  const wall = s.craft;
  lawn(k);
  foundation(k, b, '#8e877b', SURF.STONE);
  walls(k, b, wall, SURF.SIDING);
  gableRoof(k, { x: b.x, z: b.z, w: b.w, d: b.d, y: B0 + b.h, h: 0.095, ov: 0.035, oe: 0.035, color: s.shingle, trim: s.trim, wall: shade(wall, 1.08), wallSurf: SURF.BATTEN, alongZ: true }, lo);
  if (!lo) k.with(SURF.SIDING, () => k.box(0.05, 0.03, 0.006, b.x, B0 + b.h + 0.03, zf + 0.002, s.trim)); // gable vent
  chimney(k, b.x - b.w / 2 - 0.018, b.z - 0.05, G, B0 + b.h + 0.13, 0.038, 0.06, s.brick, lo);
  // porch: deck, shed roof, tapered columns on stone piers, railing
  const pd = 0.11, pw = b.w + 0.02;
  k.with(SURF.WOOD, () => k.box(pw, B0 - G, pd, b.x, G, zf + pd / 2, '#8a6a4c'));
  const ry = B0 + 0.112, rf = B0 + 0.094;
  const rl = Math.hypot(pd + 0.03, ry - rf), ra = Math.atan2(ry - rf, pd + 0.03);
  k.with(SURF.SHINGLE, () => k.cbox(pw + 0.03, 0.008, rl, b.x, (ry + rf) / 2 + 0.004, zf + (pd + 0.03) / 2, s.shingle, ra));
  for (const u of [-pw / 2 + 0.016, pw / 2 - 0.016]) {
    const x = b.x + u, z = zf + pd - 0.014;
    k.with(SURF.STONE, () => k.box(0.026, 0.042, 0.026, x, B0, z, '#8e877b'));
    if (!lo) {
      const c = new THREE.CylinderGeometry(0.007, 0.012, rf - B0 - 0.042, 4);
      c.rotateY(Math.PI / 4);
      c.translate(x, B0 + 0.042 + (rf - B0 - 0.042) / 2, z);
      k.add(c, s.trim);
    }
  }
  if (!lo) {
    for (const sx of [-1, 1]) k.box(pw / 2 - 0.07, 0.005, 0.006, b.x + sx * (pw / 4 + 0.022), B0 + 0.04, zf + pd - 0.014, s.trim);
    k.with(SURF.WOOD, () => k.box(0.07, 0.01, 0.03, b.x, G, zf + pd + 0.015, '#8a6a4c'));
  }
  const o = { trim: s.trim, panes: SURF.CRAFT };
  windows(k, b, 0, [-0.095, 0.095], B0 + 0.072, 0.052, 0.066, o, lo);
  door(k, b, 0, 0, s.doorWood, { trim: s.trim, step: false }, lo);
  windows(k, b, 1, [-0.1, 0.06], B0 + 0.072, 0.046, 0.062, o, lo);
  windows(k, b, 3, [-0.08, 0.1], B0 + 0.072, 0.046, 0.062, o, lo);
  windows(k, b, 2, [-0.08, 0.08], B0 + 0.072, 0.046, 0.062, o, lo);
  // detached garage at the back, reached by a two-strip driveway
  const gg = { x: 0.3, z: -0.32, w: 0.2, d: 0.21, y: G + 0.004, h: 0.105 };
  walls(k, gg, wall, SURF.SIDING);
  gableRoof(k, { x: gg.x, z: gg.z, w: gg.w, d: gg.d, y: gg.y + gg.h, h: 0.06, ov: 0.015, oe: 0.02, color: s.shingle, trim: s.trim, wall: shade(wall, 1.08), wallSurf: SURF.BATTEN, alongZ: true }, lo);
  garageDoor(k, { ...gg, y: gg.y + FND }, 0, 0, 0.15, 0.085, s.garageWood, { trim: s.trim }, lo);
  for (const dx of [-0.04, 0.04]) pave(k, gg.x + dx - 0.022, gg.x + dx + 0.022, gg.z + gg.d / 2, 0.485, CONC, SURF.CONCRETE);
  pave(k, b.x - 0.03, b.x + 0.03, zf + pd + 0.03, 0.485, CONC, SURF.CONCRETE);
  bed(k, s.r, b.x - pw / 2, b.x - 0.05, zf + pd + 0.03, 0.04, s, lo);
  bed(k, s.r, b.x + 0.05, b.x + pw / 2, zf + pd + 0.03, 0.04, s, lo);
  if (s.car) parkedCar(k, gg.x, 0.05, 0, s.car, lo);
  tree(k, s.r, -0.34, 0.36, s.leaf, 1.15, lo);
  if (s.backTree) conifer(k, -0.36, -0.36, 1.1, lo);
  fence(k, s, -0.25, lo);
  mailbox(k, b.x + 0.06, 0.455, lo);
}

function capeCod(k, s, lo) {
  const b = { x: -0.04, z: -0.06, w: 0.4, d: 0.26, y: B0, h: ST + 0.005 };
  const zf = b.z + b.d / 2, ye = B0 + b.h, rh = 0.17;
  const wall = s.cape;
  const wallSurf = s.capeShake ? SURF.SHINGLE : SURF.SIDING;
  lawn(k);
  foundation(k, b);
  walls(k, b, wall, wallSurf);
  gableRoof(k, { x: b.x, z: b.z, w: b.w, d: b.d, y: ye, h: rh, ov: 0.012, oe: 0.016, color: s.shingle, trim: s.trim, wall, wallSurf }, lo);
  chimney(k, b.x + 0.06, b.z, ye + 0.05, ye + rh + 0.05, 0.04, 0.05, s.brick, lo);
  // two dormers on the front slope
  for (const u of [-0.1, 0.1]) {
    const dz = zf - 0.032, dd = 0.1;
    const db = { x: b.x + u, z: dz - dd / 2, w: 0.072, d: dd, y: ye + 0.03, h: 0.075 };
    walls(k, db, wall, wallSurf);
    gableRoof(k, { x: db.x, z: db.z + 0.008, w: db.w, d: db.d + 0.016, y: db.y + db.h, h: 0.034, ov: 0.008, oe: 0.008, color: s.shingle, trim: s.trim, wall, wallSurf, alongZ: true }, lo);
    window_(k, db, 0, 0, db.y + 0.037, 0.04, 0.046, { trim: s.trim, panes: SURF.PANES, sill: false }, lo);
  }
  const o = { trim: s.trim, panes: SURF.PANES, shutter: s.shutter };
  windows(k, b, 0, [-0.11, 0.11], B0 + 0.068, 0.045, 0.062, o, lo);
  door(k, b, 0, 0, s.door, { trim: s.trim }, lo);
  const plain = { trim: s.trim, panes: SURF.PANES };
  for (const side of [1, 3]) {
    windows(k, b, side, [-0.06, 0.06], B0 + 0.068, 0.042, 0.058, plain, lo);
    window_(k, { ...b, h: 0 }, side, 0, ye + 0.06, 0.038, 0.05, plain, lo);
  }
  windows(k, b, 2, [-0.12, 0.04, 0.13], B0 + 0.068, 0.042, 0.058, plain, lo);
  // lot: picket fence in front, brick path, gravel drive
  pave(k, b.x - 0.024, b.x + 0.024, zf + 0.03, 0.485, '#a7644c', SURF.PAVERS);
  pave(k, 0.27, 0.42, -0.25, 0.485, s.drive, s.driveSurf, 0.005);
  picket(k, -0.475, 0.255, 0.45, [b.x - 0.035, b.x + 0.035], lo);
  bed(k, s.r, b.x - b.w / 2, b.x + b.w / 2, zf + 0.028, 0.042, { ...s, bloom: s.bloom || BLOOMS[0] }, lo, [[b.x - 0.04, b.x + 0.04]]);
  if (s.car) parkedCar(k, 0.345, -0.05, 0, s.car, lo);
  tree(k, s.r, -0.33, 0.26, s.leaf, 1, lo);
  if (s.backTree) tree(k, s.r, 0.32, -0.38, shade(s.leaf, 1.05), 0.95, lo);
  fence(k, s, -0.2, lo);
  mailbox(k, 0.26, 0.47, lo);
}

function modern(k, s, lo) {
  const a = { x: -0.04, z: -0.06, w: 0.46, d: 0.28, y: B0 - 0.008, h: ST + 0.012 };
  const up = { x: -0.1, z: -0.1, w: 0.3, d: 0.24, y: a.y + a.h + 0.012, h: ST };
  const zf = a.z + a.d / 2;
  lawn(k);
  foundation(k, a, '#8f8d88');
  walls(k, a, s.render, SURF.STUCCO);
  walls(k, up, s.clad, s.cladSurf);
  flatRoof(k, a.x, a.z, a.w + 0.02, a.d + 0.02, a.y + a.h, '#77746f', s.render, lo);
  flatRoof(k, up.x, up.z + 0.015, up.w + 0.05, up.d + 0.07, up.y + up.h, '#5c5a57', '#2e3033', lo);
  const g = { trim: '#2b2d30', panes: SURF.GLASS, sill: false };
  window_(k, a, 0, -0.12, a.y + 0.064, 0.16, 0.1, g, lo); // window wall
  door(k, a, 0, 0.005, s.doorWood, { trim: '#2b2d30' }, lo);
  garageDoor(k, { ...a, y: G + FND }, 0, 0.14, 0.13, 0.088, '#3a3c3f', { trim: '#2b2d30' }, lo);
  window_(k, up, 0, -0.02, up.y + 0.065, 0.22, 0.05, g, lo); // ribbon
  window_(k, up, 1, 0, up.y + 0.06, 0.12, 0.08, g, lo);
  window_(k, up, 3, 0.04, up.y + 0.06, 0.06, 0.08, g, lo);
  window_(k, a, 2, -0.06, a.y + 0.064, 0.26, 0.1, g, lo); // sliding doors to the pool
  window_(k, up, 2, 0.05, up.y + 0.06, 0.14, 0.07, g, lo);
  window_(k, a, 3, -0.04, a.y + 0.07, 0.1, 0.06, g, lo);
  // pool and patio at the back
  const pz = -0.33;
  pave(k, -0.32, 0.24, -0.255, a.z - a.d / 2, '#c9c4ba', SURF.CONCRETE, 0.003);
  pave(k, -0.3, 0.12, pz - 0.075, pz + 0.075, '#d7d2c8', SURF.CONCRETE, 0.003);
  pave(k, -0.28, 0.1, pz - 0.058, pz + 0.058, '#3f9fcf', SURF.WATER, 0.0045);
  // drive and entry
  pave(k, a.x + 0.14 - 0.08, a.x + 0.14 + 0.08, zf, 0.485, '#c9c4ba', SURF.CONCRETE, 0.005);
  for (let i = 0; i < 4; i++) pave(k, a.x - 0.012, a.x + 0.032, zf + 0.025 + i * 0.07, zf + 0.06 + i * 0.07, '#d1ccc3', SURF.CONCRETE);
  k.ground(0.2, 0.06, a.x - 0.13, G + 0.003, zf + 0.04, '#b9b2a4', SURF.ASPHALT);
  if (!lo) {
    for (let i = 0; i < 5; i++) k.with(SURF.FOLIAGE, () => k.cone(0.014, 0.035, a.x - 0.21 + i * 0.04, G, zf + 0.04, '#9aa865', 6));
    k.with(SURF.WOOD, () => k.box(0.95, 0.05, 0.006, 0, G, -0.475, s.fenceCol === '#f1efe8' ? '#3a3c3f' : s.fenceCol));
  }
  if (s.car) parkedCar(k, a.x + 0.14, 0.33, 0, s.car, lo);
  tree(k, s.r, 0.36, 0.3, '#6f8f45', 0.85, lo);
  if (!lo) for (const z of [-0.2, -0.3, -0.4]) cypress(k, 0.42, z, 0.9);
}

function mediterranean(k, s, lo) {
  const m = { x: -0.08, z: -0.1, w: 0.4, d: 0.24, y: B0, h: ST + 0.012 };
  const wg = { x: 0.17, z: 0.03, w: 0.18, d: 0.22, y: B0, h: ST + 0.012 };
  const zf = m.z + m.d / 2, zw = wg.z + wg.d / 2;
  const wall = s.stucco;
  lawn(k);
  k.ground(0.5, 0.33, -0.2, G + 0.002, 0.28, '#cbbfa8', SURF.ASPHALT); // gravel garden
  foundation(k, m, shade(wall, 0.85), SURF.STUCCO);
  foundation(k, wg, shade(wall, 0.85), SURF.STUCCO);
  walls(k, m, wall, SURF.STUCCO);
  walls(k, wg, wall, SURF.STUCCO);
  hipRoof(k, { x: m.x, z: m.z, w: m.w, d: m.d, y: B0 + m.h, h: 0.065, ov: 0.022, color: s.tile, trim: shade(wall, 0.95), roofSurf: SURF.TILE }, lo);
  hipRoof(k, { x: wg.x, z: wg.z, w: wg.w, d: wg.d, y: B0 + wg.h + 0.004, h: 0.06, ov: 0.022, color: s.tile, trim: shade(wall, 0.95), roofSurf: SURF.TILE }, lo);
  const o = { trim: '#4a3527', panes: SURF.CRAFT, shutter: lo ? null : '#5b3b25' };
  windows(k, m, 0, [-0.15, -0.06], B0 + 0.07, 0.04, 0.066, o, lo);
  door(k, m, 0, 0.05, '#5b3b25', { trim: '#4a3527' }, lo);
  garageDoor(k, wg, 0, 0, 0.13, 0.088, '#6b4a33', { trim: '#4a3527' }, lo);
  const plain = { trim: '#4a3527', panes: SURF.CRAFT };
  windows(k, m, 3, [-0.05, 0.06], B0 + 0.07, 0.04, 0.062, plain, lo);
  windows(k, m, 2, [-0.13, 0, 0.13], B0 + 0.07, 0.04, 0.062, plain, lo);
  windows(k, wg, 1, [-0.04, 0.05], B0 + 0.07, 0.04, 0.062, plain, lo);
  // courtyard wall with a gap for the path, terracotta pots, olive and cypresses
  if (!lo) {
    k.with(SURF.STUCCO, () => {
      k.box(0.37, 0.034, 0.014, -0.255, G, 0.27, wall);
      k.box(0.014, 0.034, 0.14, -0.44, G, 0.2, wall);
    });
    for (const x of [-0.1, 0.03]) {
      k.cyl(0.011, 0.008, 0.02, x, G, zf + 0.03, '#b2603e', 8);
      shrub(k, x, zf + 0.03 - 0.002, 0.014, '#6f8a4a');
    }
    for (const x of [-0.42, -0.34]) cypress(k, x, -0.38, 1.1);
    cypress(k, 0.4, -0.38, 1.0);
  }
  pave(k, m.x + 0.025, m.x + 0.075, zf, 0.485, '#b58a6a', SURF.PAVERS, 0.005);
  pave(k, wg.x - 0.09, wg.x + 0.09, zw, 0.485, '#c09878', SURF.PAVERS, 0.005);
  tree(k, s.r, -0.3, 0.12, '#8a9a6a', 0.95, lo);
  if (s.car) parkedCar(k, wg.x, 0.33, 0, s.car, lo);
  fence(k, { ...s, fenceCol: shade(wall, 0.92) }, -0.2, lo);
}

const STYLES = [colonial, ranch, craftsman, capeCod, modern, mediterranean];
export const HOUSE_VARIANTS = 12;

// Variant v: style v % 6, mirrored for the second six; colours from r.
export function house(r, v) {
  const style = v % STYLES.length;
  const seed = Math.floor(r() * 1e9);
  const spec = (rr) => ({
    r: rr,
    siding: pick(SIDING, rr), craft: pick(CRAFT_SIDING, rr), brick: pick(BRICKS, rr), stucco: pick(STUCCO, rr),
    shingle: pick(SHINGLES, rr), tile: pick(TILES, rr), door: pick(DOORS, rr), shutter: pick(SHUTTERS, rr),
    trim: rr() < 0.8 ? TRIM : '#e6dfcc', brickWalls: rr() < 0.3, cape: pick(['#eeece4', '#b8bcbc', '#9c8a72', '#eeece4'], rr),
    capeShake: rr() < 0.35, car: rr() < 0.65 ? pick(CARS, rr) : null, fence: rr() < 0.75, fenceCol: pick(FENCES, rr),
    leaf: pick(FOLIAGE, rr), hedge: pick(FOLIAGE, rr), bloom: rr() < 0.5 ? pick(BLOOMS, rr) : null,
    conifer: rr() < 0.35, backTree: rr() < 0.6, garage: rr() < 0.7 ? '#f1efe8' : '#d9d2c0',
    garageWood: pick(['#8a6446', '#f1efe8', '#6e5038'], rr), doorWood: pick(['#6b4a35', '#8a6446', '#4a3527'], rr),
    drive: rr() < 0.55 ? ASPH : CONC, render: pick(['#f2f0eb', '#e4e2dd', '#d9d6cf'], rr),
    clad: pick(['#8a6446', '#3b3d40', '#a17a55', '#55575a'], rr), cladSurf: rr() < 0.5 ? SURF.WOOD : SURF.BATTEN,
    doorWoodModern: '#8a6446', path: pick(['#b9b2a6', '#a7644c', '#c4b49a'], rr),
  });
  const build = (lo) => {
    const s = spec(rngFrom(seed));
    s.driveSurf = s.drive === ASPH ? SURF.ASPHALT : SURF.CONCRETE;
    const k = new Kit();
    STYLES[style](k, s, lo);
    return k.build(v >= STYLES.length);
  };
  return { geo: build(false), lo: { geo: build(true) } };
}

function rngFrom(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
