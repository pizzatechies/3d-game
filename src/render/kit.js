// Geometry kit for the procedural models. Every part carries a vertex colour,
// a night-glow type and a surface type; the shader in surfaces.js turns the
// surface type into a material pattern (siding, brick, shingles, lawn...).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const tmpColor = new THREE.Color();

// Colours that light up at night (see daynight.js): 1 windows, 2 lamps, 3 tail lights.
export const LAMP = '#fff1c9';
export const HEAD = '#fffbe8';
export const TAIL = '#e0322a';
export const GLASS_DAY = '#55636f';
export const GLOW = new Map([
  ['#9fd0ee', 1], ['#6fa7d4', 1], ['#5b8fbf', 1], ['#86bddc', 1], ['#4f83a8', 1], ['#7c8a96', 1], ['#6c7b88', 1],
  [GLASS_DAY, 1],
  [LAMP, 2], [HEAD, 2], [TAIL, 3],
]);

// Surface types understood by the shader (keep in step with surfaces.js).
export const SURF = {
  NONE: 0, SIDING: 1, BRICK: 2, SHINGLE: 3, GLASS: 4, LAWN: 5, CONCRETE: 6, ASPHALT: 7,
  WOOD: 8, STUCCO: 9, STONE: 10, GARAGE: 11, TILE: 12, FOLIAGE: 13, BATTEN: 14, METAL: 15,
  PANES: 16, CRAFT: 17, DOOR: 18, WATER: 19, MULCH: 20, PAVERS: 21,
};

export class Kit {
  constructor() { this.parts = []; this.surf = 0; }

  // Use a surface type for the parts added inside fn.
  with(surf, fn) {
    const prev = this.surf;
    this.surf = surf;
    fn(this);
    this.surf = prev;
    return this;
  }

  add(g, color, glow = GLOW.get(color) || 0, surf = this.surf, keepUV = false) {
    g = g.index ? g.toNonIndexed() : g;
    const uv = keepUV && g.attributes.uv ? g.attributes.uv.array : null;
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    tmpColor.set(color);
    for (let i = 0; i < n; i++) { arr[i * 3] = tmpColor.r; arr[i * 3 + 1] = tmpColor.g; arr[i * 3 + 2] = tmpColor.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(n).fill(glow), 1));
    g.setAttribute('surf', new THREE.BufferAttribute(new Float32Array(n).fill(surf), 1));
    g.setAttribute('wuv', new THREE.BufferAttribute(uv ? new Float32Array(uv) : new Float32Array(n * 2), 2));
    this.parts.push(g);
    return this;
  }

  // Run fn, then rotate (about y) and move everything it added.
  xform(ry, x, y, z, fn) {
    const from = this.parts.length;
    fn(this);
    for (let i = from; i < this.parts.length; i++) {
      if (ry) this.parts[i].rotateY(ry);
      this.parts[i].translate(x, y, z);
    }
    return this;
  }

  box(w, h, d, x, y, z, color, ry = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (ry) g.rotateY(ry);
    g.translate(x, y + h / 2, z);
    return this.add(g, color);
  }

  // Box centred on (x, y, z), turned by rx then ry.
  cbox(w, h, d, x, y, z, color, rx = 0, ry = 0, rz = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rz) g.rotateZ(rz);
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    return this.add(g, color);
  }

  // Upright plane facing +z (turned by ry), centred on (x, y, z), with uv for the shader.
  plane(w, h, x, y, z, color, ry = 0, surf = this.surf) {
    const g = new THREE.PlaneGeometry(w, h);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    return this.add(g, color, GLOW.get(color) || 0, surf, true);
  }

  // Flat ground patch facing up, centred on (x, z) at height y.
  ground(w, d, x, y, z, color, surf = this.surf) {
    const g = new THREE.PlaneGeometry(w, d);
    g.rotateX(-Math.PI / 2);
    g.translate(x, y, z);
    return this.add(g, color, 0, surf, true);
  }

  cyl(rt, rb, h, x, y, z, color, seg = 8) {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg);
    g.translate(x, y + h / 2, z);
    return this.add(g, color);
  }

  cone(r, h, x, y, z, color, seg = 6) {
    const g = new THREE.ConeGeometry(r, h, seg);
    g.translate(x, y + h / 2, z);
    return this.add(g, color);
  }

  ball(r, x, y, z, color, detail = 0) {
    const g = new THREE.IcosahedronGeometry(r, detail);
    g.translate(x, y, z);
    return this.add(g, color);
  }

  // Smooth squashed sphere (shrubs, tree crowns).
  blob(r, x, y, z, color, sy = 1, seg = 7) {
    const g = new THREE.SphereGeometry(r, seg, Math.max(3, seg - 2));
    if (sy !== 1) g.scale(1, sy, 1);
    g.translate(x, y, z);
    return this.add(g, color);
  }

  // Triangle from three points (one-sided, wound counter-clockwise when seen from the front).
  tri(a, b, c, color) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c], 3));
    g.computeVertexNormals();
    return this.add(g, color);
  }

  // Quad a-b-c-d (counter-clockwise from the front).
  quad(a, b, c, d, color) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
    g.computeVertexNormals();
    return this.add(g, color);
  }

  // Gable roof over a w x d footprint, ridge along x (or z when alongZ).
  gable(w, h, d, x, y, z, color, alongZ = false) {
    const a = w / 2, b = d / 2;
    const p = [
      -a, 0, b, a, 0, b, a, h, 0, -a, 0, b, a, h, 0, -a, h, 0, // front slope
      a, 0, -b, -a, 0, -b, -a, h, 0, a, 0, -b, -a, h, 0, a, h, 0, // back slope
      -a, 0, -b, -a, 0, b, -a, h, 0, // left gable
      a, 0, b, a, 0, -b, a, h, 0, // right gable
    ];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.computeVertexNormals();
    if (alongZ) g.rotateY(Math.PI / 2);
    g.translate(x, y, z);
    return this.add(g, color);
  }

  // Four-sided pyramid roof.
  hip(w, h, d, x, y, z, color) {
    const g = new THREE.ConeGeometry(Math.SQRT1_2, h, 4);
    g.rotateY(Math.PI / 4);
    g.scale(w, 1, d);
    g.translate(x, y + h / 2, z);
    return this.add(g, color);
  }

  // Horizontal window bands around a box body.
  bands(w, d, x, z, y0, y1, step, color, inset = 0.012) {
    for (let y = y0; y + 0.06 <= y1; y += step) this.box(w + inset, 0.065, d + inset, x, y, z, color);
    return this;
  }

  build(mirror = false) {
    if (mirror) for (const g of this.parts) mirrorX(g);
    const g = mergeGeometries(this.parts, false);
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

// Mirror a non-indexed geometry left to right, keeping faces front-facing.
function mirrorX(g) {
  g.scale(-1, 1, 1);
  for (const attr of Object.values(g.attributes)) {
    const a = attr.array, s = attr.itemSize;
    for (let t = 0; t + 2 < attr.count; t += 3) {
      for (let c = 0; c < s; c++) {
        const i1 = (t + 1) * s + c, i2 = (t + 2) * s + c;
        const tmp = a[i1]; a[i1] = a[i2]; a[i2] = tmp;
      }
    }
    attr.needsUpdate = true;
  }
}
