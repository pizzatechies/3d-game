// Procedural low-poly models. Each model is one merged geometry with baked
// vertex colours, front door facing +z, sitting on y = 0, centred on its tile.
import * as THREE from 'three';
import { Z } from '../config.js';

import { Kit, SURF, LAMP, HEAD, TAIL } from './kit.js';
import { house, HOUSE_VARIANTS } from './houses.js';

// ---------- palettes ----------
const WALLS = ['#f4efe6', '#f1d4ad', '#cfe1ee', '#f3df9b', '#ebc4bc', '#d7e6c4', '#ffffff'];
const ROOFS = ['#b5523b', '#58616e', '#8c4c37', '#3e6b8a', '#6a8d48', '#c7703f'];
const BRICK = ['#a65a43', '#8f4a3a', '#b8704f'];
const GLASS = ['#6fa7d4', '#5b8fbf', '#86bddc', '#4f83a8'];
const AWN = ['#e2493b', '#2f8f6f', '#3b6fd1', '#e9a23b', '#8b4fc7'];
const DOOR = '#6b4a35';
const WIN = '#9fd0ee';
const DARK = '#3a3f47';
const CONC = '#cfcac0';
const STEEL = '#9aa0a8';

const pick = (arr, r) => arr[Math.floor(r() * arr.length) % arr.length];

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// ---------- residential ----------
function apartments(r) {
  const k = new Kit();
  const shape = Math.floor(r() * 3);
  if (shape === 0) {
    const wall = pick(BRICK, r);
    const h = 0.62;
    k.with(SURF.BRICK, () => k.box(0.66, h, 0.56, 0, 0, 0, wall));
    k.bands(0.66, 0.56, 0, 0, 0.1, h - 0.05, 0.17, WIN, 0.01);
    k.box(0.7, 0.04, 0.6, 0, h, 0, '#d8d2c6');
    k.box(0.14, 0.08, 0.12, 0.15, h + 0.04, -0.1, STEEL);
    k.box(0.12, 0.18, 0.02, 0, 0, 0.285, DOOR);
  } else if (shape === 1) {
    for (let u = 0; u < 3; u++) {
      const x = -0.24 + u * 0.24;
      const c = pick(WALLS, r);
      k.with(SURF.SIDING, () => k.box(0.23, 0.48, 0.56, x, 0, 0, c));
      k.with(SURF.SHINGLE, () => k.gable(0.25, 0.18, 0.6, x, 0.48, 0, pick(['#4b4b4d', '#5d5248', '#6e7173', '#3c4350'], r), true));
      k.box(0.07, 0.15, 0.02, x, 0, 0.285, DOOR);
      k.box(0.12, 0.08, 0.02, x, 0.26, 0.285, WIN);
    }
  } else {
    const wall = pick(WALLS, r);
    const h = 0.78;
    k.box(0.68, h, 0.3, 0, 0, -0.18, wall);
    k.box(0.3, h, 0.36, -0.19, 0, 0.15, wall);
    k.bands(0.68, 0.3, 0, -0.18, 0.1, h - 0.05, 0.17, WIN, 0.01);
    k.bands(0.3, 0.36, -0.19, 0.15, 0.1, h - 0.05, 0.17, WIN, 0.01);
    k.box(0.7, 0.03, 0.32, 0, h, -0.18, DARK);
    k.box(0.32, 0.03, 0.38, -0.19, h, 0.15, DARK);
    k.ball(0.1, 0.22, 0.14, 0.2, '#5d9e44');
  }
  return { geo: k.build() };
}

function tower(r) {
  const k = new Kit();
  const shape = Math.floor(r() * 3);
  const wall = pick(['#f2efe8', '#e8dccb', '#d4dde6', '#efe3d0'], r);
  const glass = pick(GLASS, r);
  if (shape === 0) {
    const h = 1.9;
    k.box(0.58, h, 0.58, 0, 0, 0, wall);
    k.bands(0.58, 0.58, 0, 0, 0.12, h - 0.06, 0.15, glass, 0.012);
    k.box(0.62, 0.05, 0.62, 0, h, 0, DARK);
    k.box(0.24, 0.14, 0.24, 0.1, h + 0.05, 0.05, '#c9c4bb');
  } else if (shape === 1) {
    k.box(0.68, 0.6, 0.68, 0, 0, 0, wall);
    k.bands(0.68, 0.68, 0, 0, 0.12, 0.56, 0.15, glass);
    k.box(0.54, 0.9, 0.54, 0, 0.6, 0, wall);
    k.bands(0.54, 0.54, 0, 0, 0.7, 1.46, 0.15, glass);
    k.box(0.4, 0.5, 0.4, 0, 1.5, 0, wall);
    k.bands(0.4, 0.4, 0, 0, 1.58, 1.96, 0.15, glass);
    k.box(0.43, 0.04, 0.43, 0, 2.0, 0, DARK);
  } else {
    const h = 2.1;
    k.cyl(0.31, 0.31, h, 0, 0, 0, wall, 8);
    for (let y = 0.12; y < h - 0.06; y += 0.15) k.cyl(0.318, 0.318, 0.065, 0, y, 0, glass, 8);
    k.cyl(0.33, 0.33, 0.05, 0, h, 0, DARK, 8);
    k.cyl(0.015, 0.015, 0.3, 0, h + 0.05, 0, STEEL, 4);
  }
  return { geo: k.build() };
}

// ---------- commercial ----------
function shop(r) {
  const k = new Kit();
  const wall = pick(['#f4efe6', '#f3df9b', '#e9d3c3', '#d9e4ee', '#c8d8b8'], r);
  const awn = pick(AWN, r);
  const shape = Math.floor(r() * 3);
  const h = shape === 2 ? 0.44 : 0.34;
  k.box(0.72, h, 0.56, 0, 0, -0.04, wall);
  k.box(0.56, 0.16, 0.02, 0, 0.03, 0.245, WIN);
  k.box(0.1, 0.17, 0.02, 0.29, 0, 0.245, DOOR);
  // striped awning
  for (let s = 0; s < 6; s++) {
    k.box(0.105, 0.03, 0.17, -0.2625 + s * 0.105, 0.22, 0.31, s % 2 ? '#ffffff' : awn);
  }
  k.box(0.74, 0.03, 0.58, 0, h, -0.04, DARK);
  if (shape === 0) k.box(0.42, 0.11, 0.03, 0, h + 0.03, 0.2, awn);
  if (shape === 1) { k.box(0.16, 0.08, 0.14, -0.18, h + 0.03, -0.12, STEEL); k.box(0.1, 0.1, 0.1, 0.2, h + 0.03, -0.1, STEEL); }
  if (shape === 2) k.bands(0.72, 0.56, 0, -0.04, 0.3, 0.4, 0.2, WIN, 0.01);
  return { geo: k.build() };
}

function office(r) {
  const k = new Kit();
  const shape = Math.floor(r() * 3);
  const glass = pick(GLASS, r);
  if (shape === 0) {
    const h = 1.0;
    k.box(0.68, h, 0.58, 0, 0, 0, '#e6e2da');
    k.bands(0.68, 0.58, 0, 0, 0.2, h - 0.04, 0.13, glass, 0.012);
    k.box(0.7, 0.16, 0.6, 0, 0, 0, '#3e4652');
    k.box(0.5, 0.1, 0.02, 0, 0.02, 0.305, WIN);
    k.box(0.72, 0.04, 0.62, 0, h, 0, DARK);
  } else if (shape === 1) {
    const h = 0.72;
    const wall = pick(BRICK, r);
    k.box(0.78, h, 0.68, 0, 0, 0, wall);
    k.bands(0.78, 0.68, 0, 0, 0.18, h - 0.04, 0.16, WIN, 0.01);
    k.box(0.6, 0.12, 0.02, 0, 0.02, 0.345, WIN);
    k.box(0.5, 0.14, 0.04, 0, h, 0.2, pick(AWN, r));
    k.box(0.8, 0.03, 0.7, 0, h, 0, DARK);
  } else {
    const h = 1.25;
    k.box(0.6, h, 0.6, 0, 0, 0, glass);
    for (const x of [-0.3, -0.1, 0.1, 0.3]) {
      k.box(0.025, h, 0.62, x, 0, 0, '#e8eef4');
      k.box(0.62, h, 0.025, 0, 0, x, '#e8eef4');
    }
    k.box(0.64, 0.05, 0.64, 0, h, 0, '#e8eef4');
  }
  return { geo: k.build() };
}

function skyscraper(r) {
  const k = new Kit();
  const shape = Math.floor(r() * 3);
  const glass = pick(GLASS, r);
  const trim = pick(['#e8eef4', '#d9d4cb', '#2f3640'], r);
  if (shape === 0) {
    const h = 3.0;
    k.box(0.62, h, 0.62, 0, 0, 0, glass);
    k.bands(0.62, 0.62, 0, 0, 0.15, h - 0.1, 0.18, trim, 0.008);
    k.box(0.48, 0.25, 0.48, 0, h, 0, trim);
    k.cyl(0.012, 0.012, 0.5, 0, h + 0.25, 0, STEEL, 4);
  } else if (shape === 1) {
    k.box(0.72, 1.2, 0.72, 0, 0, 0, glass);
    k.bands(0.72, 0.72, 0, 0, 0.15, 1.15, 0.18, trim, 0.008);
    k.box(0.56, 1.3, 0.56, 0, 1.2, 0, glass);
    k.bands(0.56, 0.56, 0, 0, 1.3, 2.45, 0.18, trim, 0.008);
    k.box(0.4, 0.6, 0.4, 0, 2.5, 0, glass);
    k.cone(0.06, 0.6, 0, 3.1, 0, trim, 4);
  } else {
    const h = 2.6;
    k.box(0.6, h, 0.6, 0, 0, 0, trim);
    for (const x of [-0.18, 0, 0.18]) {
      k.box(0.12, h - 0.1, 0.61, x, 0.08, 0, glass);
      k.box(0.61, h - 0.1, 0.12, 0, 0.08, x, glass);
    }
    k.hip(0.62, 0.45, 0.62, 0, h, 0, glass);
  }
  return { geo: k.build() };
}

// ---------- industrial ----------
function sawtooth(k, w, d, x, y, z, color, n = 3) {
  const step = d / n;
  for (let s = 0; s < n; s++) k.gable(w, 0.12, step, x, y, z - d / 2 + step * (s + 0.5), color);
}

function workshop(r) {
  const k = new Kit();
  const shape = Math.floor(r() * 3);
  const wall = pick(['#b7b1a5', '#a5a9ad', '#c4b393', '#9fb0a0'], r);
  const smoke = [];
  if (shape === 0) {
    k.box(0.76, 0.3, 0.6, 0, 0, 0, wall);
    sawtooth(k, 0.76, 0.6, 0, 0.3, 0, '#6f757c');
    k.box(0.22, 0.2, 0.02, 0.16, 0, 0.305, '#5c5f63');
    k.box(0.22, 0.2, 0.02, -0.16, 0, 0.305, '#5c5f63');
  } else if (shape === 1) {
    k.box(0.6, 0.34, 0.5, -0.06, 0, 0, wall);
    k.box(0.62, 0.03, 0.52, -0.06, 0.34, 0, DARK);
    k.cyl(0.05, 0.06, 0.62, 0.3, 0, -0.18, '#8a8178');
    k.box(0.18, 0.18, 0.02, -0.06, 0, 0.255, '#5c5f63');
    smoke.push([0.3, 0.64, -0.18]);
  } else {
    k.box(0.5, 0.3, 0.4, -0.12, 0, -0.1, wall);
    k.gable(0.54, 0.12, 0.44, -0.12, 0.3, -0.1, '#6f757c');
    k.cyl(0.12, 0.12, 0.3, 0.26, 0, -0.16, '#d8d4cc', 10);
    k.box(0.12, 0.1, 0.12, 0.2, 0, 0.22, '#b5874f');
    k.box(0.1, 0.1, 0.1, 0.3, 0, 0.12, '#b5874f');
    k.box(0.1, 0.08, 0.1, 0.2, 0.1, 0.22, '#c99a5c');
  }
  return { geo: k.build(), smoke };
}

function factory(r) {
  const k = new Kit();
  const shape = Math.floor(r() * 2);
  const wall = pick(['#b7b1a5', '#a5a9ad', '#b49a7c'], r);
  const smoke = [];
  if (shape === 0) {
    k.box(0.8, 0.45, 0.62, 0, 0, 0, wall);
    sawtooth(k, 0.8, 0.62, 0, 0.45, 0, '#62686f', 4);
    for (const x of [-0.26, -0.08]) {
      k.cyl(0.05, 0.065, 0.95, x, 0, -0.2, '#8a8178');
      k.cyl(0.055, 0.055, 0.06, x, 0.8, -0.2, '#d24b3a');
      smoke.push([x, 0.95, -0.2]);
    }
    k.box(0.26, 0.24, 0.02, 0.18, 0, 0.315, '#5c5f63');
  } else {
    k.box(0.4, 0.38, 0.6, -0.2, 0, 0, wall);
    k.box(0.42, 0.03, 0.62, -0.2, 0.38, 0, DARK);
    for (const z of [-0.2, 0, 0.2]) {
      k.cyl(0.1, 0.1, 0.72, 0.22, 0, z, '#d9d6cf', 10);
      k.cone(0.1, 0.08, 0.22, 0.72, z, '#b8b3a9', 10);
    }
    k.box(0.04, 0.04, 0.5, 0.1, 0.6, 0, STEEL);
  }
  return { geo: k.build(), smoke };
}

function plant(r) {
  const k = new Kit();
  const shape = Math.floor(r() * 2);
  const smoke = [];
  if (shape === 0) {
    k.box(0.8, 0.62, 0.7, 0, 0, 0.02, '#a9a39a');
    k.bands(0.8, 0.7, 0, 0.02, 0.32, 0.6, 0.2, '#7c8a96', 0.01);
    k.box(0.82, 0.04, 0.72, 0, 0.62, 0.02, DARK);
    k.cyl(0.07, 0.09, 1.45, -0.26, 0, -0.26, '#efeae2');
    for (const y of [0.9, 1.15, 1.38]) k.cyl(0.078, 0.078, 0.07, -0.26, y, -0.26, '#d24b3a');
    smoke.push([-0.26, 1.45, -0.26]);
    k.cyl(0.13, 0.13, 0.4, 0.24, 0, -0.24, '#c8c3b8', 10);
  } else {
    for (const [x, z] of [[-0.2, -0.18], [0.2, -0.18]]) {
      k.cyl(0.17, 0.17, 0.34, x, 0, z, '#e4e1da', 12);
      k.cyl(0.175, 0.175, 0.03, x, 0.34, z, '#b8b3a9', 12);
    }
    k.cyl(0.07, 0.07, 1.05, 0.0, 0, 0.18, '#9aa0a8', 8);
    k.cyl(0.09, 0.09, 0.05, 0.0, 1.05, 0.18, '#d24b3a', 8);
    k.box(0.7, 0.04, 0.04, 0, 0.38, 0.0, STEEL);
    k.box(0.26, 0.26, 0.22, -0.24, 0, 0.22, '#a9a39a');
    smoke.push([0.0, 1.1, 0.18]);
  }
  return { geo: k.build(), smoke };
}

// ---------- services ----------
function coalPlant(tier = 0) {
  const k = new Kit();
  k.box(1.92, 0.03, 1.92, 0, 0, 0, '#b9b4aa');
  k.box(1.1, 0.5, 0.6, -0.3, 0, 0.45, '#9c4a3a');
  k.gable(1.14, 0.16, 0.64, -0.3, 0.5, 0.45, '#5b6068');
  k.box(0.5, 0.82, 0.5, -0.45, 0, -0.2, '#8c8f94');
  k.bands(0.5, 0.5, -0.45, -0.2, 0.3, 0.8, 0.2, '#6c7b88');
  k.cyl(0.11, 0.14, 2.1, -0.62, 0, -0.62, '#efeae2', 10);
  for (const y of [1.35, 1.65, 1.95]) k.cyl(0.118, 0.118, 0.1, -0.62, y, -0.62, '#d24b3a', 10);
  // cooling tower (hyperboloid)
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    pts.push(new THREE.Vector2(0.42 - 0.16 * Math.sin(t * Math.PI * 0.85), t * 1.0));
  }
  const lathe = new THREE.LatheGeometry(pts, 16);
  lathe.translate(0.45, 0, -0.3);
  k.add(lathe, '#d3d0c9');
  k.cone(0.28, 0.2, 0.55, 0, 0.55, '#2c2c2e', 7);
  k.box(0.2, 0.14, 0.5, 0.15, 0, 0.55, '#3b3b3d');
  // smoke: [x, y, z, steam]; with scrubbers the chimneys give off steam
  const clean = tier >= 2;
  const smoke = [[-0.62, 2.1, -0.62, clean], [0.45, 1.0, -0.3, true]];
  if (tier >= 1) {
    // twin boilers: a second boiler house and chimney, and a pylon out
    k.box(0.22, 0.45, 0.28, -0.27, 0, -0.55, '#8c8f94');
    k.bands(0.22, 0.28, -0.27, -0.55, 0.2, 0.43, 0.15, '#6c7b88');
    k.cyl(0.09, 0.12, 1.8, -0.25, 0, -0.85, '#efeae2', 10);
    for (const y of [1.15, 1.45]) k.cyl(0.098, 0.098, 0.09, -0.25, y, -0.85, '#d24b3a', 10);
    smoke.push([-0.25, 1.8, -0.85, clean]);
    k.cyl(0.014, 0.028, 0.95, 0.85, 0, 0.85, STEEL, 4);
    k.box(0.32, 0.02, 0.02, 0.85, 0.82, 0.85, STEEL);
    k.box(0.24, 0.02, 0.02, 0.85, 0.68, 0.85, STEEL);
  }
  if (clean) {
    // flue-gas scrubbers, piped to the chimneys
    for (const [x, z] of [[0.1, -0.84], [-0.05, -0.62]]) {
      k.cyl(0.095, 0.095, 0.5, x, 0, z, '#dfe3e6', 10);
      k.cyl(0.1, 0.1, 0.06, x, 0.3, z, '#4fa66a', 10);
      k.cone(0.095, 0.08, x, 0.5, z, '#c6cbd0', 10);
    }
    k.box(0.36, 0.05, 0.05, -0.08, 0.42, -0.84, STEEL);
    k.box(0.05, 0.05, 0.3, -0.05, 0.42, -0.75, STEEL);
  }
  return { geo: k.build(), smoke };
}

function windTower() {
  const k = new Kit();
  k.box(0.3, 0.04, 0.3, 0, 0, 0, '#c9c5bd');
  k.cyl(0.025, 0.05, 1.2, 0, 0, 0, '#f4f6f8', 8);
  k.box(0.08, 0.08, 0.2, 0, 1.18, -0.02, '#e9edf0');
  return { geo: k.build() };
}

function windRotor() {
  const k = new Kit();
  k.ball(0.045, 0, 0, 0, '#f4f6f8', 0);
  for (let b = 0; b < 3; b++) {
    const g = new THREE.BoxGeometry(0.04, 0.55, 0.012);
    g.translate(0, 0.29, 0);
    g.rotateZ((b * Math.PI * 2) / 3);
    k.add(g, '#f4f6f8');
  }
  return { geo: k.build() };
}

function park(tier = 0) {
  const k = new Kit();
  k.box(0.98, 0.025, 0.98, 0, 0, 0, '#8fd36a');
  k.box(0.98, 0.03, 0.12, 0, 0, 0, '#e8dcc0');
  k.box(0.12, 0.03, 0.98, 0, 0, 0, '#e8dcc0');
  if (tier >= 2) {
    // a two-bowl fountain in a wide basin
    k.cyl(0.21, 0.22, 0.06, 0, 0.02, 0, '#d8d2c4', 16);
    k.cyl(0.18, 0.18, 0.065, 0, 0.02, 0, '#58b6e8', 16);
    k.cyl(0.03, 0.045, 0.16, 0, 0.02, 0, '#d8d2c4', 8);
    k.cyl(0.09, 0.06, 0.03, 0, 0.17, 0, '#d8d2c4', 12);
    k.cyl(0.075, 0.075, 0.032, 0, 0.17, 0, '#7cc8ef', 12);
    k.cyl(0.012, 0.02, 0.1, 0, 0.2, 0, '#c9ecfb', 6);
  } else {
    k.cyl(0.14, 0.15, 0.06, 0, 0.02, 0, '#d8d2c4', 12);
    k.cyl(0.11, 0.11, 0.065, 0, 0.02, 0, '#58b6e8', 12);
    k.cyl(0.02, 0.02, 0.12, 0, 0.02, 0, '#d8d2c4', 6);
  }
  const trees = [[-0.3, -0.3, 0.14], [0.31, 0.28, 0.12]];
  if (tier < 2) trees.push([0.3, -0.32, 0.1]);
  else trees.push([-0.42, -0.13, 0.08], [-0.13, -0.42, 0.08], [0.42, 0.13, 0.08]);
  for (const [x, z, s] of trees) {
    k.cyl(0.022, 0.022, 0.1, x, 0, z, '#7a5536', 5);
    k.ball(s, x, 0.1 + s * 0.8, z, '#4f9a3c', 1);
  }
  if (tier >= 1) {
    // playground: sandpit, swings and a slide
    k.box(0.3, 0.032, 0.3, -0.28, 0, 0.28, '#e7d3a1');
    for (const x of [-0.4, -0.2]) {
      k.cbox(0.012, 0.2, 0.012, x, 0.12, 0.16, '#e2493b', 0.25);
      k.cbox(0.012, 0.2, 0.012, x, 0.12, 0.24, '#e2493b', -0.25);
    }
    k.box(0.21, 0.014, 0.014, -0.3, 0.21, 0.2, '#e2493b');
    for (const x of [-0.34, -0.26]) {
      k.box(0.004, 0.13, 0.004, x, 0.08, 0.2, '#5d6570');
      k.box(0.045, 0.008, 0.03, x, 0.075, 0.2, '#3b6fd1');
    }
    k.box(0.07, 0.12, 0.07, -0.38, 0.03, 0.38, '#3b6fd1');
    k.cbox(0.06, 0.008, 0.2, -0.38, 0.09, 0.26, '#f2c14e', -0.55);
  } else {
    for (const [x, z, c] of [[-0.3, 0.27, '#ff7aa2'], [-0.22, 0.34, '#ffd34d'], [-0.36, 0.36, '#ffffff']]) {
      k.box(0.07, 0.05, 0.07, x, 0.02, z, c);
    }
  }
  if (tier >= 2) {
    // bandstand
    k.cyl(0.13, 0.14, 0.04, 0.3, 0.02, -0.3, '#efe9dc', 8);
    for (let c = 0; c < 6; c++) {
      const a = (c / 6) * Math.PI * 2;
      k.cyl(0.008, 0.008, 0.13, 0.3 + Math.cos(a) * 0.1, 0.06, -0.3 + Math.sin(a) * 0.1, '#ffffff', 4);
    }
    k.cone(0.15, 0.09, 0.3, 0.19, -0.3, '#b5523b', 8);
    for (const [x, z, c] of [[0.1, 0.42, '#ff7aa2'], [0.2, 0.42, '#ffd34d'], [-0.42, -0.42, '#ffffff'], [0.42, -0.08, '#ff7aa2']]) {
      k.box(0.07, 0.05, 0.07, x, 0.02, z, c);
    }
    for (const [x, z] of [[0.09, 0.4], [-0.09, -0.4], [0.4, -0.09], [-0.4, 0.09]]) {
      k.cyl(0.006, 0.008, 0.22, x, 0.02, z, '#5d6570', 5);
      k.box(0.03, 0.03, 0.03, x, 0.24, z, LAMP);
    }
  }
  k.box(0.16, 0.035, 0.05, 0.22, 0.04, 0.1, '#8b5a3c');
  return { geo: k.build() };
}

function school(tier = 0) {
  const k = new Kit();
  const h = tier >= 1 ? 0.8 : 0.5; // a second storey
  k.box(1.94, 0.025, 1.94, 0, 0, 0, '#c9c5bd');
  // sports field, ringed by a running track on a campus
  if (tier >= 2) k.box(1.02, 0.028, 0.94, 0.45, 0, -0.5, '#c8664a');
  k.box(0.9, 0.03, 0.82, 0.45, 0, -0.5, '#6fbf4f');
  k.box(0.02, 0.035, 0.7, 0.45, 0, -0.5, '#ffffff');
  k.box(0.78, 0.035, 0.02, 0.45, 0, -0.16, '#ffffff');
  k.box(0.78, 0.035, 0.02, 0.45, 0, -0.84, '#ffffff');
  // building
  k.box(1.5, h, 0.5, -0.12, 0, 0.5, '#c9634a');
  k.bands(1.5, 0.5, -0.12, 0.5, 0.12, h - 0.02, 0.2, WIN, 0.01);
  k.box(1.54, 0.04, 0.54, -0.12, h, 0.5, '#e8e2d6');
  k.box(0.5, h, 0.8, -0.62, 0, -0.15, '#c9634a');
  k.bands(0.5, 0.8, -0.62, -0.15, 0.12, h - 0.02, 0.2, WIN, 0.01);
  k.box(0.54, 0.04, 0.84, -0.62, h, -0.15, '#e8e2d6');
  k.box(0.3, 0.3, 0.04, -0.12, 0, 0.77, '#f2c14e');
  k.box(0.18, 0.2, 0.02, -0.12, 0, 0.795, DOOR);
  k.cyl(0.012, 0.012, h + 0.3, 0.45, 0, 0.5, STEEL, 4);
  k.box(0.16, 0.1, 0.01, 0.53, h + 0.16, 0.5, '#3b6fd1');
  if (tier >= 2) {
    // solar panels on the roof
    for (const x of [-0.7, -0.42, -0.14, 0.14]) {
      k.cbox(0.24, 0.014, 0.3, x, h + 0.1, 0.5, '#2b3f63', -0.4);
      k.cbox(0.02, 0.06, 0.02, x, h + 0.06, 0.6, STEEL);
    }
    k.cbox(0.3, 0.014, 0.24, -0.62, h + 0.1, -0.3, '#2b3f63', 0, 0, 0.4);
  }
  // bus
  k.box(0.14, 0.12, 0.36, 0.75, 0, 0.45, '#f2b705');
  k.box(0.142, 0.04, 0.3, 0.75, 0.06, 0.46, '#2d3440');
  return { geo: k.build() };
}

// ---------- nature & traffic ----------
function trees(variant) {
  const k = new Kit();
  const r = rng(variant * 7919);
  const n = variant === 1 ? 3 : variant === 2 ? 3 : 4;
  for (let t = 0; t < n; t++) {
    const x = (r() - 0.5) * 0.6, z = (r() - 0.5) * 0.6;
    const s = 0.7 + r() * 0.5;
    const pine = variant === 1 || (variant === 3 && r() < 0.5) || (variant === 2 && t === 0);
    k.cyl(0.022 * s, 0.03 * s, 0.12 * s, x, 0, z, '#6a4c36', 5);
    k.with(SURF.FOLIAGE, () => {
      if (pine) {
        k.cone(0.15 * s, 0.3 * s, x, 0.08 * s, z, '#2f5e36', 8);
        k.cone(0.115 * s, 0.24 * s, x, 0.22 * s, z, '#386a3c', 8);
        k.cone(0.075 * s, 0.18 * s, x, 0.36 * s, z, '#417543', 7);
      } else {
        k.blob(0.15 * s, x, 0.25 * s, z, t % 2 ? '#5a8f40' : '#4d8139', 0.88, 7);
        k.blob(0.1 * s, x + 0.07 * s, 0.2 * s, z + 0.04 * s, t % 2 ? '#62983f' : '#558a3c', 0.9, 6);
      }
    });
  }
  return { geo: k.build() };
}

function car() {
  const k = new Kit();
  k.box(0.085, 0.045, 0.18, 0, 0.012, 0, '#ffffff');
  k.box(0.075, 0.04, 0.09, 0, 0.057, -0.012, '#dfe7ee');
  k.box(0.09, 0.02, 0.03, 0, 0.0, 0.06, '#33373d');
  k.box(0.09, 0.02, 0.03, 0, 0.0, -0.06, '#33373d');
  k.box(0.018, 0.014, 0.006, -0.028, 0.03, 0.091, HEAD);
  k.box(0.018, 0.014, 0.006, 0.028, 0.03, 0.091, HEAD);
  k.box(0.016, 0.012, 0.006, -0.03, 0.032, -0.091, TAIL);
  k.box(0.016, 0.012, 0.006, 0.03, 0.032, -0.091, TAIL);
  return { geo: k.build() };
}

function lamp() {
  const k = new Kit();
  k.cyl(0.008, 0.011, 0.3, 0, 0, 0, '#5d6570', 5);
  k.box(0.012, 0.012, 0.09, 0, 0.29, -0.04, '#5d6570');
  k.box(0.035, 0.018, 0.05, 0, 0.275, -0.085, LAMP);
  return { geo: k.build() };
}

// A small tree in a pit on the kerb of an upgraded road.
function streetTree() {
  const k = new Kit();
  k.box(0.1, 0.006, 0.1, 0, 0, 0, '#5b4636');
  k.cyl(0.008, 0.011, 0.13, 0, 0, 0, '#6a4c36', 5);
  k.with(SURF.FOLIAGE, () => {
    k.blob(0.07, 0, 0.17, 0, '#4f8a3a', 0.95, 7);
    k.blob(0.045, 0.03, 0.13, 0.025, '#5a9441', 0.9, 6);
  });
  return { geo: k.build() };
}

// The planted median down the middle of a boulevard, one tile long along z.
function median() {
  const k = new Kit();
  k.box(0.1, 0.03, 1, 0, 0.02, 0, '#cfcac0');
  k.with(SURF.LAWN, () => k.box(0.075, 0.035, 0.985, 0, 0.02, 0, '#6fae4f'));
  k.with(SURF.FOLIAGE, () => {
    for (const z of [-0.32, 0.32]) k.box(0.05, 0.035, 0.26, 0, 0.05, z, '#3f7a35');
    k.blob(0.06, 0, 0.2, 0, '#4d8139', 0.95, 7);
  });
  k.cyl(0.007, 0.01, 0.13, 0, 0.05, 0, '#6a4c36', 5);
  return { geo: k.build() };
}

function capitol(tier = 0) {
  const k = new Kit();
  const stone = '#efe9dc', trim = '#d9d0bd';
  const gold = tier >= 2 ? '#e3b341' : null;
  k.box(2.9, 0.04, 2.9, 0, 0, 0, '#cfc8b8');
  k.box(2.2, 0.08, 1.5, 0, 0.04, 0.1, trim);
  k.box(2.0, 0.42, 1.2, 0, 0.12, 0.1, stone);
  k.bands(2.0, 1.2, 0, 0.1, 0.2, 0.5, 0.16, '#9fd0ee', 0.01);
  k.box(2.08, 0.05, 1.28, 0, 0.54, 0.1, trim);
  // portico columns
  for (let c = 0; c < 6; c++) k.cyl(0.035, 0.035, 0.42, -0.45 + c * 0.18, 0.12, 0.8, '#ffffff', 8);
  k.box(1.08, 0.05, 0.22, 0, 0.54, 0.78, trim);
  k.gable(1.1, 0.18, 0.24, 0, 0.59, 0.78, stone);
  // drum and dome
  k.cyl(0.42, 0.42, 0.3, 0, 0.59, 0.05, stone, 16);
  for (let c = 0; c < 12; c++) {
    const a = (c / 12) * Math.PI * 2;
    k.cyl(0.02, 0.02, 0.28, Math.cos(a) * 0.45, 0.6, 0.05 + Math.sin(a) * 0.45, '#ffffff', 6);
  }
  k.cyl(0.47, 0.47, 0.04, 0, 0.88, 0.05, gold || trim, 16);
  const dome = new THREE.SphereGeometry(0.4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  dome.translate(0, 0.92, 0.05);
  k.add(dome, gold || '#f4f1ea');
  k.cyl(0.06, 0.08, 0.2, 0, 1.3, 0.05, gold || stone, 8);
  k.cyl(0.006, 0.006, 0.3, 0, 1.5, 0.05, '#8a8f96', 4);
  k.box(0.14, 0.08, 0.005, 0.07, 1.7, 0.05, '#3b6fd1');
  // lawn, path, lamps
  if (tier >= 1) {
    // a paved square with flags and two fountains
    k.box(1.7, 0.05, 0.62, 0, 0, 1.12, '#e6dfcf');
    for (const x of [-0.6, 0.6]) {
      k.cyl(0.17, 0.18, 0.08, x, 0.05, 1.12, '#d8d2c4', 14);
      k.cyl(0.145, 0.145, 0.085, x, 0.05, 1.12, '#58b6e8', 14);
      k.cyl(0.015, 0.02, 0.14, x, 0.05, 1.12, '#c9ecfb', 6);
    }
    for (const [x, c] of [[-0.22, '#3b6fd1'], [0, '#ffffff'], [0.22, '#e2493b']]) {
      k.cyl(0.007, 0.007, 0.62, x, 0.05, 1.36, '#8a8f96', 4);
      k.box(0.13, 0.08, 0.006, x + 0.068, 0.57, 1.36, c);
    }
    if (tier >= 2) {
      // a statue on a plinth in front of the steps
      k.box(0.12, 0.12, 0.12, 0, 0.05, 0.96, '#d9d0bd');
      k.cyl(0.03, 0.035, 0.14, 0, 0.17, 0.96, '#b48a3c', 6);
      k.ball(0.03, 0, 0.34, 0.96, '#b48a3c', 0);
    }
  } else k.box(0.3, 0.045, 0.9, 0, 0, 1.0, '#e8dcc0');
  for (const x of [-1.2, 1.2]) for (const z of [-1.1, 1.1]) {
    k.cyl(0.025, 0.025, 0.1, x, 0, z, '#7a5536', 5);
    k.ball(0.14, x, 0.2, z, '#4f9a3c', 1);
  }
  for (const x of [-0.25, 0.25]) { k.cyl(0.01, 0.01, 0.3, x, 0, 1.35, '#5d6570', 5); k.box(0.04, 0.04, 0.04, x, 0.3, 1.35, LAMP); }
  return { geo: k.build() };
}

function islandBlock() {
  const k = new Kit();
  k.box(1, 1, 1, 0, 0, 0, '#ffffff');
  for (let y = 0.1; y < 0.9; y += 0.15) k.box(1.02, 0.07, 1.02, 0, y, 0, '#9fd0ee');
  k.box(1.04, 0.03, 1.04, 0, 1, 0, '#c9c4ba');
  return { geo: k.build() };
}

function puff() {
  const g = new THREE.IcosahedronGeometry(0.09, 0);
  const k = new Kit();
  k.add(g, '#ffffff');
  return { geo: k.build() };
}

// ---------- registry ----------
const VARIANTS = 6;
const variantsFor = (z, L) => (z === Z.R && L === 1 ? HOUSE_VARIANTS : VARIANTS);
const BUILDERS = {
  [Z.R]: [null, house, apartments, tower],
  [Z.C]: [null, shop, office, skyscraper],
  [Z.I]: [null, workshop, factory, plant],
};

export function createModels() {
  const models = {};
  for (const z of [Z.R, Z.C, Z.I]) {
    for (let L = 1; L <= 3; L++) {
      for (let v = 0; v < variantsFor(z, L); v++) {
        const r = rng(z * 1000 + L * 100 + v * 17 + 3);
        const m = BUILDERS[z][L](r, v);
        models[`z${z}-${L}-${v}`] = m;
        if (m.lo) models[`z${z}-${L}-${v}~lo`] = m.lo;
      }
    }
  }
  models.coal = coalPlant();
  models.windTower = windTower();
  models.windRotor = windRotor();
  models.park = park();
  models.school = school();
  // upgraded services: "coal+1", "park+2"... (wind turbines just grow)
  for (let t = 1; t <= 2; t++) {
    models[`coal+${t}`] = coalPlant(t);
    models[`park+${t}`] = park(t);
    models[`school+${t}`] = school(t);
    models[`capitol+${t}`] = capitol(t);
  }
  models.streetTree = streetTree();
  models.median = median();
  for (let v = 1; v <= 3; v++) models[`tree${v}`] = trees(v);
  models.car = car();
  models.puff = puff();
  models.lamp = lamp();
  models.capitol = capitol();
  models.block = islandBlock();
  return models;
}

export function zoneModelKey(zone, level, variant) {
  return `z${zone}-${level}-${variant % variantsFor(zone, level)}`;
}

// Small helper for one-off pieces (road parts, lot plates...).
export function kitGeo(fn) {
  const k = new Kit();
  fn(k);
  return k.build();
}
