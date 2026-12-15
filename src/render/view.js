// Keeps the 3D scene in step with the world: lots, roads, trees, buildings,
// services, traffic, smoke, and the build preview.
import * as THREE from 'three';
import { N, T, Z, S, TER, SERVICES, MAX_TIER } from '../config.js';
import { hash2 } from '../rng.js';
import { Pool } from './pool.js';
import { createModels, zoneModelKey, kitGeo } from './models.js';
import { buildGround, buildWater, Overlay } from './terrain.js';
import { Traffic } from './traffic.js';
import { Smoke } from './smoke.js';
import { addNightGlow } from '../daynight.js';
import { Neighbors } from './neighbors.js';

const DIR_ANGLE = [Math.PI / 2, 0, -Math.PI / 2, Math.PI]; // +x, +z, -x, -z
const FACE_ANGLE = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
const WIND_ANGLE = 0.7;
const SVC_MODEL = { [S.COAL]: 'coal', [S.WIND]: 'windTower', [S.PARK]: 'park', [S.SCHOOL]: 'school', [S.CAPITOL]: 'capitol' };

const LOT_COLORS = {
  [Z.R]: [new THREE.Color('#86d97c'), new THREE.Color('#6a9a45')],
  [Z.C]: [new THREE.Color('#7fb8f0'), new THREE.Color('#d4d0c8')],
  [Z.I]: [new THREE.Color('#f0cc66'), new THREE.Color('#bab4a9')],
};
const OK = new THREE.Color('#ffffff');
const BAD = new THREE.Color('#ff4b3a');
// upgraded roads: fresh, darker asphalt; boulevards get warm paving stones
const ROAD_TINT = [OK, new THREE.Color(0.74, 0.74, 0.77), new THREE.Color(0.62, 0.62, 0.66)];
const KERB_TINT = [OK, OK, new THREE.Color(1, 0.84, 0.66)];

const m4 = new THREE.Matrix4();
const qt = new THREE.Quaternion();
const pv = new THREE.Vector3();
const sv = new THREE.Vector3();
const Y = new THREE.Vector3(0, 1, 0);
const ZA = new THREE.Vector3(0, 0, 1);

function place(x, y, z, angle = 0, sx = 1, sy = 1, sz = sx) {
  qt.setFromAxisAngle(Y, angle);
  return m4.compose(pv.set(x, y, z), qt, sv.set(sx, sy, sz));
}

export const wx = (x) => x - N / 2 + 0.5;

export class CityView {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.models = createModels();
    this.focus = { x: 0, z: 0, r: 16, r2: 256 }; // detailed houses within r of the camera focus
    this.mat = addNightGlow(new THREE.MeshLambertMaterial({ vertexColors: true }));
    this.pools = {};
    this.bld = new Array(N * N).fill(null);
    this.anims = new Map();
    this.rotors = new Map();
    this.spin = 0;
    this.time = 0;

    const P = (geo, cap, opt) => { const p = new Pool(geo, this.mat, cap, opt); this.root.add(p.mesh); return p; };
    const SIDEWALK = '#cbc7be';
    this.lots = P(kitGeo((k) => k.box(0.94, 0.02, 0.94, 0, 0, 0, '#ffffff')), 512, { colors: true, shadow: false });
    this.road = P(kitGeo((k) => k.box(1, 0.02, 1, 0, 0, 0, '#4d525b')), 512, { shadow: false, colors: true });
    this.dash = P(kitGeo((k) => k.box(0.045, 0.004, 0.2, 0, 0.02, 0.25, '#f3efe2')), 512, { shadow: false });
    // avenues: a double yellow centre line instead of dashes
    this.yline = P(kitGeo((k) => { for (const x of [-0.019, 0.019]) k.box(0.017, 0.004, 0.5, x, 0.02, 0.25, '#f2c230'); }), 256, { shadow: false });
    this.curb = P(kitGeo((k) => k.box(1, 0.035, 0.13, 0, 0, 0.435, SIDEWALK)), 512, { shadow: false, colors: true });
    this.corner = P(kitGeo((k) => k.box(0.13, 0.035, 0.13, 0.435, 0, 0.435, SIDEWALK)), 256, { shadow: false, colors: true });
    this.deck = P(kitGeo((k) => k.box(1, 0.1, 1, 0, -0.1, 0, '#a19c93')), 64);
    this.pillar = P(kitGeo((k) => k.box(0.16, 0.32, 0.5, 0, -0.42, 0, '#8d8880')), 64);
    this.rail = P(kitGeo((k) => k.box(1, 0.07, 0.035, 0, 0.02, 0.47, '#ece8df')), 128);
    this.trees = [null, 1, 2, 3].map((v) => (v ? P(this.models[`tree${v}`].geo, 1024, {}) : null));
    this.rotorPool = P(this.models.windRotor.geo, 32, { receive: false });
    this.lamps = P(this.models.lamp.geo, 256, { receive: false });
    this.streetTrees = P(this.models.streetTree.geo, 256, { receive: false });
    this.median = P(this.models.median.geo, 128, {});
    this.roadTier = new Uint8Array(N * N);
    this.neighbors = new Neighbors(this.root, this.models.block.geo, this.mat);

    this.traffic = new Traffic(null, this.models.car.geo, this.mat);
    this.root.add(this.traffic.pool.mesh);
    this.smoke = new Smoke(this.models.puff.geo);
    this.root.add(this.smoke.pool.mesh);

    this.overlay = new Overlay();
    this.root.add(this.overlay.mesh);

    // build preview
    const quad = new THREE.PlaneGeometry(0.98, 0.98);
    quad.rotateX(-Math.PI / 2);
    quad.translate(0, 0.08, 0);
    const pmat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false });
    this.preview = new Pool(quad, pmat, 256, { colors: true, shadow: false, receive: false });
    this.preview.mesh.renderOrder = 3;
    this.root.add(this.preview.mesh);

    const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 0.3, 1));
    edges.translate(0, 0.15, 0);
    this.cursor = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthTest: false }));
    this.cursor.renderOrder = 5;
    this.cursor.visible = false;
    this.root.add(this.cursor);

    this.ghostMat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.6, depthWrite: false });
    this.ghost = new THREE.Mesh(new THREE.BufferGeometry(), this.ghostMat);
    this.ghost.visible = false;
    this.ghost.renderOrder = 4;
    this.root.add(this.ghost);
  }

  setWorld(world) {
    this.world = world;
    for (const o of [this.ground, this.water]) if (o) { this.root.remove(o); o.geometry.dispose(); }
    this.ground = buildGround(world);
    this.water = buildWater(world);
    this.root.add(this.ground, this.water);
    for (const p of [this.lots, this.road, this.dash, this.yline, this.curb, this.corner, this.deck, this.pillar, this.rail, this.rotorPool, this.lamps, this.streetTrees, this.median, ...this.trees.slice(1), ...Object.values(this.pools)]) p.clear();
    this.roadTier.fill(0);
    this.bld.fill(null);
    this.anims.clear();
    this.rotors.clear();
    this.traffic.clear();
    this.traffic.w = world;
    this.smoke.clear();
    this.animate = false;
    world.markAll();
    this.sync();
    this.animate = true;
  }

  poolFor(key) {
    let p = this.pools[key];
    if (!p) {
      p = new Pool(this.models[key].geo, this.mat, 64, {});
      this.pools[key] = p;
      this.root.add(p.mesh);
    }
    return p;
  }

  sync() {
    const w = this.world;
    if (!w.dirty.size) return;
    for (const i of w.dirty) this.syncTile(i);
    w.dirty.clear();
    const roads = [];
    for (let i = 0; i < N * N; i++) if (w.type[i] === T.ROAD) roads.push(i);
    this.traffic.setRoads(roads);
  }

  syncTile(i) {
    const w = this.world;
    const x = i % N, z = (i / N) | 0;
    const px = wx(x), pz = wx(z);
    const type = w.type[i];

    // trees
    const tv = type === T.EMPTY ? w.tree[i] : 0;
    for (let v = 1; v <= 3; v++) if (v !== tv) this.trees[v].remove(i);
    if (tv && !this.trees[tv].has(i)) {
      const s = 0.85 + hash2(x, z, 1) * 0.35;
      this.trees[tv].set(i, place(px, 0, pz, hash2(x, z, 2) * 6.28, s, s * (0.9 + hash2(x, z, 4) * 0.3), s));
    }

    // lot plates
    if (type === T.ZONE) this.lots.set(i, place(px, 0, pz), LOT_COLORS[w.zone[i]][w.level[i] > 0 ? 1 : 0]);
    else this.lots.remove(i);

    this.syncRoad(i, x, z, px, pz);
    this.syncBuilding(i, x, z, px, pz);
  }

  syncRoad(i, x, z, px, pz) {
    const w = this.world;
    const isRoad = w.type[i] === T.ROAD;
    const bridge = isRoad && w.terrain[i] === TER.WATER;
    if (!isRoad) {
      if (!this.road.has(i)) return;
      this.road.remove(i); this.deck.remove(i); this.pillar.remove(i); this.median.remove(i);
      for (let d = 0; d < 4; d++) {
        const k = i * 4 + d;
        for (const p of [this.dash, this.yline, this.curb, this.corner, this.rail, this.lamps, this.streetTrees]) p.remove(k);
      }
      return;
    }
    const tier = Math.min(MAX_TIER, w.upg[i]);
    if (this.animate && this.road.has(i) && tier > this.roadTier[i]) this.smoke.burst(px, pz, 3, '#fff3d0');
    this.roadTier[i] = tier;
    const mask = w.roadMask(x, z);
    let n = 0;
    for (let d = 0; d < 4; d++) if (mask & (1 << d)) n++;
    this.road.set(i, place(px, 0, pz), ROAD_TINT[tier]);
    if (bridge) {
      this.deck.set(i, place(px, 0, pz));
      const alongX = (mask & 5) && !(mask & 10);
      this.pillar.set(i, place(px, 0, pz, alongX ? 0 : Math.PI / 2));
    } else { this.deck.remove(i); this.pillar.remove(i); }
    // a boulevard's straight stretches get a planted median
    const med = tier === 2 && !bridge && (mask === 5 || mask === 10);
    if (med) this.median.set(i, place(px, 0, pz, mask === 5 ? Math.PI / 2 : 0)); else this.median.remove(i);
    // lamps and street trees along the kerbs (or bridge rails), as an
    // offset along the side: a street has a lamp on every other tile, an
    // avenue alternates lamps and trees, a boulevard has both on each side
    const lampAt = [null, null, null, null], treeAt = [null, null, null, null];
    const sides = [];
    for (let d = 0; d < 4; d++) if (!(mask & (1 << d))) sides.push(d);
    if (tier === 0) {
      if (!bridge && n <= 2 && (x + z) % 2 === 0 && sides.length) lampAt[sides[0]] = 0;
    } else {
      sides.slice(0, 2).forEach((d, k) => {
        if (tier === 1) {
          if ((x + z + k) % 2 === 0) lampAt[d] = 0;
          else if (!bridge && n <= 2) treeAt[d] = 0;
        } else {
          lampAt[d] = bridge ? 0 : -0.22;
          if (!bridge && n <= 2) treeAt[d] = 0.22;
        }
      });
    }
    for (let d = 0; d < 4; d++) {
      const k = i * 4 + d;
      const a = DIR_ANGLE[d], sx = Math.sin(a), sz = Math.cos(a);
      const lo = lampAt[d], to = treeAt[d];
      if (lo !== null) this.lamps.set(k, place(px + sx * 0.43 + sz * lo, bridge ? 0.02 : 0.035, pz + sz * 0.43 - sx * lo, a));
      else this.lamps.remove(k);
      if (to !== null) this.streetTrees.set(k, place(px + sx * 0.44 + sz * to, 0.035, pz + sz * 0.44 - sx * to, hash2(x, z, d + 7) * 6.28));
      else this.streetTrees.remove(k);
      const has = mask & (1 << d);
      if (has && n <= 2 && tier === 0) this.dash.set(k, place(px, 0, pz, a)); else this.dash.remove(k);
      if (has && n <= 2 && tier > 0 && !med) this.yline.set(k, place(px, 0, pz, a)); else this.yline.remove(k);
      if (!has && !bridge) this.curb.set(k, place(px, 0, pz, a), KERB_TINT[tier]); else this.curb.remove(k);
      if (!has && bridge) this.rail.set(k, place(px, 0, pz, a)); else this.rail.remove(k);
      const nxt = (d + 1) % 4;
      if (!bridge && has && (mask & (1 << nxt))) this.corner.set(k, place(px, 0, pz, -d * Math.PI / 2), KERB_TINT[tier]);
      else this.corner.remove(k);
    }
  }

  syncBuilding(i, x, z, px, pz) {
    const w = this.world;
    const type = w.type[i];
    let key = null, angle = 0, sy = 1, cx = px, cz = pz;
    if (type === T.ZONE && w.level[i] > 0) {
      const L = w.level[i], v = w.variant[i];
      key = zoneModelKey(w.zone[i], L, v);
      angle = FACE_ANGLE[w.facing[i]];
      const hv = ((v >> 3) & 15) / 15;
      sy = L === 3 ? 0.78 + hv * 0.55 : L === 2 ? 0.9 + hv * 0.25 : 1;
    } else if (type === T.SVC && w.anchor[i] === i) {
      const s = w.svc[i], size = SERVICES[s].size, tier = Math.min(MAX_TIER, w.upg[i]);
      key = SVC_MODEL[s];
      // upgraded wind turbines grow taller; other services have their own models
      if (s === S.WIND) sy = 1 + 0.2 * tier; else if (tier) key += `+${tier}`;
      cx += (size - 1) / 2; cz += (size - 1) / 2;
      angle = s === S.WIND ? WIND_ANGLE : FACE_ANGLE[w.facing[i]];
    }
    const prev = this.bld[i];
    if (prev && prev.key === key && prev.angle === angle && prev.sy === sy) return;
    if (prev) this.removeBuilding(i, prev);
    if (!key) {
      if (prev && this.animate) this.smoke.burst(prev.cx, prev.cz, 4, '#cfc6b6');
      return;
    }
    const b = { key, angle, sy, cx, cz, pool: this.poolFor(this.lodKey(key, cx, cz)) };
    this.bld[i] = b;
    if (this.animate) {
      this.anims.set(i, { b, t0: this.time });
      b.pool.set(i, place(cx, 0, cz, angle, 0.9, sy * 0.05, 0.9));
      this.smoke.burst(cx, cz, 4);
    } else {
      b.pool.set(i, place(cx, 0, cz, angle, 1, sy, 1));
    }
    // chimneys
    const sm = this.models[key].smoke;
    if (sm && sm.length) {
      const ca = Math.cos(angle), sa = Math.sin(angle);
      this.smoke.setEmitters(i, sm.map(([mx, my, mz, steam]) => ({
        x: cx + mx * ca + mz * sa, y: my * sy, z: cz - mx * sa + mz * ca, steam: !!steam,
      })));
    }
    if (key === 'windTower') this.rotors.set(i, { cx, cz, phase: Math.random() * 6, sy, sc: 1 + (sy - 1) * 0.75 });
  }

  // Models with a light version (houses) use it away from the camera focus.
  lodKey(key, cx, cz) {
    if (!this.models[key + '~lo']) return key;
    const dx = cx - this.focus.x, dz = cz - this.focus.z;
    return dx * dx + dz * dz <= this.focus.r2 ? key : key + '~lo';
  }

  setFocus(x, z, dist) {
    const r = dist < 50 ? Math.max(7, Math.min(24, dist * 0.75)) : 0;
    const f = this.focus;
    if (Math.abs(x - f.x) < 1.5 && Math.abs(z - f.z) < 1.5 && Math.abs(r - f.r) < Math.max(1, f.r * 0.12)) return;
    f.x = x; f.z = z; f.r = r; f.r2 = r * r;
    for (let i = 0; i < this.bld.length; i++) {
      const b = this.bld[i];
      if (!b || !this.models[b.key + '~lo']) continue;
      const want = this.poolFor(this.lodKey(b.key, b.cx, b.cz));
      if (want === b.pool) continue;
      b.pool.mesh.getMatrixAt(b.pool.slotOf.get(i), m4);
      b.pool.remove(i);
      want.set(i, m4);
      b.pool = want;
    }
  }

  removeBuilding(i, prev) {
    prev.pool.remove(i);
    this.bld[i] = null;
    this.anims.delete(i);
    this.smoke.setEmitters(i, null);
    if (this.rotors.has(i)) { this.rotors.delete(i); this.rotorPool.remove(i); }
  }

  update(dt, stats) {
    this.time += dt;
    // construction pop-up
    for (const [i, a] of this.anims) {
      const t = Math.min(1, (this.time - a.t0) / 0.45);
      const e = 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2); // ease-out back
      const b = a.b;
      b.pool.set(i, place(b.cx, 0, b.cz, b.angle, 0.9 + 0.1 * t, b.sy * Math.max(0.05, e), 0.9 + 0.1 * t));
      if (t >= 1) this.anims.delete(i);
    }
    // wind turbines
    this.spin += dt * 2.4;
    const ca = Math.cos(WIND_ANGLE), sa = Math.sin(WIND_ANGLE);
    for (const [i, r] of this.rotors) {
      const hx = r.cx + 0.1 * sa, hz = r.cz + 0.1 * ca;
      qt.setFromAxisAngle(Y, WIND_ANGLE);
      const qs = new THREE.Quaternion().setFromAxisAngle(ZA, this.spin + r.phase);
      qt.multiply(qs);
      this.rotorPool.set(i, m4.compose(pv.set(hx, 1.22 * r.sy, hz), qt, sv.set(r.sc, r.sc, r.sc)));
    }
    if (stats) this.traffic.update(dt, 4 + (stats.pop + stats.jobs * 0.5) / 9);
    this.smoke.update(dt);
  }

  // ----- preview -----
  showPreview(ops) {
    this.preview.clear();
    if (!ops) return;
    for (const o of ops) {
      const x = o.i % N, z = (o.i / N) | 0;
      this.preview.set(o.i, place(wx(x), 0, wx(z)), o.ok ? OK : BAD);
    }
  }

  showCursor(x, z, size = 1, color = '#ffffff') {
    if (x < 0) { this.cursor.visible = false; return; }
    this.cursor.visible = true;
    this.cursor.position.set(wx(x) + (size - 1) / 2, 0, wx(z) + (size - 1) / 2);
    this.cursor.scale.set(size, 1, size);
    this.cursor.material.color.set(color);
  }

  showGhost(svc, x, z, ok) {
    if (!svc || x < 0) { this.ghost.visible = false; return; }
    const key = SVC_MODEL[svc];
    const size = SERVICES[svc].size;
    if (this.ghost.userData.key !== key) {
      this.ghost.geometry = this.models[key].geo;
      this.ghost.userData.key = key;
    }
    const angle = svc === S.WIND ? WIND_ANGLE : 0;
    this.ghost.position.set(wx(x) + (size - 1) / 2, 0.01, wx(z) + (size - 1) / 2);
    this.ghost.rotation.y = angle;
    this.ghost.visible = true;
    this.ghostMat.opacity = ok ? 0.65 : 0.3;
  }
}
