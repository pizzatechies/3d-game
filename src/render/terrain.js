// Ground mesh (a diorama slab with water carved in), water surface and the
// data overlay that tints tiles for the power / pollution / land value views.
import * as THREE from 'three';
import { N, TER } from '../config.js';
import { hash2 } from '../rng.js';

const LAND_Y = 0;
const BED_Y = -0.36;
const WATER_Y = -0.1;
const BASE_Y = -1.6;

export function tileToWorld(x, z) {
  return [x - N / 2 + 0.5, z - N / 2 + 0.5];
}

export function buildGround(world) {
  const pos = [], nor = [], col = [];
  const c = new THREE.Color();
  const quad = (a, b, cc, d, n, color) => {
    for (const p of [a, b, cc, a, cc, d]) pos.push(...p);
    for (let k = 0; k < 6; k++) { nor.push(...n); col.push(color.r, color.g, color.b); }
  };
  const grassA = new THREE.Color('#79bb57'), grassB = new THREE.Color('#8cc865');
  const sand = new THREE.Color('#e7d39c'), bed = new THREE.Color('#5b8f86');
  const dirt = new THREE.Color('#7b5b40'), dirtDark = new THREE.Color('#5e4430');
  const bank = new THREE.Color('#cdb680');
  const h = (x, z) => (world.terrain[world.idx(x, z)] === TER.WATER ? BED_Y : LAND_Y);

  for (let z = 0; z < N; z++) {
    for (let x = 0; x < N; x++) {
      const i = world.idx(x, z);
      const t = world.terrain[i];
      const x0 = x - N / 2, z0 = z - N / 2, x1 = x0 + 1, z1 = z0 + 1;
      const y = h(x, z);
      if (t === TER.WATER) c.copy(bed);
      else if (t === TER.SAND) c.copy(sand).offsetHSL(0, 0, (hash2(x, z) - 0.5) * 0.03);
      else {
        const n = 0.5 + 0.5 * Math.sin(x * 0.35 + Math.sin(z * 0.21) * 2) * Math.cos(z * 0.3 - x * 0.1);
        c.copy(grassA).lerp(grassB, n * 0.7 + hash2(x, z, 3) * 0.3);
      }
      quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], c);

      // side walls toward lower neighbours / map edge
      const sides = [
        [x + 1, z, [x1, 0, z1], [x1, 0, z0], [1, 0, 0]],
        [x - 1, z, [x0, 0, z0], [x0, 0, z1], [-1, 0, 0]],
        [x, z + 1, [x0, 0, z1], [x1, 0, z1], [0, 0, 1]],
        [x, z - 1, [x1, 0, z0], [x0, 0, z0], [0, 0, -1]],
      ];
      for (const [nx, nz, a, b, n] of sides) {
        const edge = !world.inb(nx, nz);
        const ny = edge ? BASE_Y : h(nx, nz);
        if (ny >= y) continue;
        const top = y, bot = ny;
        if (edge) {
          // grass lip then soil
          const lip = t === TER.WATER ? top : top - 0.06;
          if (t !== TER.WATER) quad([a[0], lip, a[2]], [b[0], lip, b[2]], [b[0], top, b[2]], [a[0], top, a[2]], n, t === TER.SAND ? sand : grassA);
          const mid = -0.7;
          quad([a[0], mid, a[2]], [b[0], mid, b[2]], [b[0], lip, b[2]], [a[0], lip, a[2]], n, dirt);
          quad([a[0], bot, a[2]], [b[0], bot, b[2]], [b[0], mid, b[2]], [a[0], mid, a[2]], n, dirtDark);
        } else {
          quad([a[0], bot, a[2]], [b[0], bot, b[2]], [b[0], top, b[2]], [a[0], top, a[2]], n, bank);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.receiveShadow = true;
  return mesh;
}

export function buildWater(world) {
  // one quad per water tile plus walls at the map edge
  const pos = [], nor = [];
  const quad = (a, b, c, d, n) => {
    for (const p of [a, b, c, a, c, d]) pos.push(...p);
    for (let k = 0; k < 6; k++) nor.push(...n);
  };
  const y = WATER_Y;
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    if (world.terrain[world.idx(x, z)] !== TER.WATER) continue;
    const x0 = x - N / 2, z0 = z - N / 2, x1 = x0 + 1, z1 = z0 + 1;
    quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0]);
    if (x === N - 1) quad([x1, BED_Y, z1], [x1, BED_Y, z0], [x1, y, z0], [x1, y, z1], [1, 0, 0]);
    if (x === 0) quad([x0, BED_Y, z0], [x0, BED_Y, z1], [x0, y, z1], [x0, y, z0], [-1, 0, 0]);
    if (z === N - 1) quad([x0, BED_Y, z1], [x1, BED_Y, z1], [x1, y, z1], [x0, y, z1], [0, 0, 1]);
    if (z === 0) quad([x1, BED_Y, z0], [x0, BED_Y, z0], [x0, y, z0], [x1, y, z0], [0, 0, -1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const mat = new THREE.MeshPhongMaterial({
    color: '#3d9fd6', specular: '#cfefff', shininess: 70, transparent: true, opacity: 0.86,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = true;
  return mesh;
}

export class Overlay {
  constructor() {
    this.data = new Uint8Array(N * N * 4);
    this.tex = new THREE.DataTexture(this.data, N, N, THREE.RGBAFormat);
    this.tex.magFilter = THREE.NearestFilter;
    this.tex.minFilter = THREE.NearestFilter;
    this.tex.colorSpace = THREE.SRGBColorSpace;
    const g = new THREE.PlaneGeometry(N, N);
    g.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    this.mesh.position.y = 0.07;
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;
    this.mode = 'none';
  }

  setMode(mode) {
    this.mode = mode;
    this.mesh.visible = mode !== 'none';
    const smooth = mode === 'smog' || mode === 'value';
    this.tex.magFilter = smooth ? THREE.LinearFilter : THREE.NearestFilter;
    this.tex.needsUpdate = true;
  }

  update(world) {
    if (this.mode === 'none') return;
    const d = this.data;
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const i = world.idx(x, z);
      // texture rows run bottom-up after the plane rotation: row = N-1-z
      const o = ((N - 1 - z) * N + x) * 4;
      let r = 0, g = 0, b = 0, a = 0;
      if (this.mode === 'power') {
        if (world.type[i] !== 0) {
          if (world.powered[i]) { r = 255; g = 214; b = 64; a = 150; } else { r = 220; g = 50; b = 60; a = 170; }
        }
      } else if (this.mode === 'smog') {
        const v = world.smog[i] / 100;
        if (v > 0.03) { r = 120 + 60 * v; g = 90 - 40 * v; b = 40; a = Math.min(220, 40 + v * 230); }
      } else if (this.mode === 'value') {
        if (world.terrain[i] !== TER.WATER) {
          const v = world.value[i] / 100;
          // red -> yellow -> teal
          if (v < 0.5) { r = 230; g = 70 + v * 2 * 150; b = 60; } else { r = 230 - (v - 0.5) * 2 * 200; g = 220; b = 60 + (v - 0.5) * 2 * 130; }
          a = 140;
        }
      }
      d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = a;
    }
    this.tex.needsUpdate = true;
  }
}
