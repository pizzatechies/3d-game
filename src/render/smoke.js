// Puffs of smoke and steam rising from chimneys.
import * as THREE from 'three';
import { Pool } from './pool.js';

const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const p = new THREE.Vector3();
const sc = new THREE.Vector3();
const GREY = new THREE.Color('#9a9894');
const WHITE = new THREE.Color('#f4f4f2');

export class Smoke {
  constructor(geo, cap = 600) {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this.pool = new Pool(geo, mat, 256, { colors: true, shadow: false, receive: false });
    this.cap = cap;
    this.emitters = new Map(); // tile -> [{x,y,z,steam}]
    this.puffs = [];
    this.nextId = 1;
  }

  setEmitters(tile, list) {
    if (list && list.length) this.emitters.set(tile, list);
    else this.emitters.delete(tile);
  }

  update(dt) {
    for (const list of this.emitters.values()) {
      for (const e of list) {
        if (this.puffs.length >= this.cap) break;
        if (Math.random() < dt * (e.steam ? 1.6 : 0.9)) {
          this.puffs.push({
            id: this.nextId++, x: e.x + (Math.random() - 0.5) * 0.04, y: e.y, z: e.z + (Math.random() - 0.5) * 0.04,
            vy: 0.28 + Math.random() * 0.16, vx: 0.08 + Math.random() * 0.05, age: 0,
            life: 2.2 + Math.random() * 1.4, size: e.steam ? 1.6 : 0.9 + Math.random() * 0.4,
            color: e.steam ? WHITE : GREY, rot: Math.random() * 6,
          });
        }
      }
    }
    for (let k = this.puffs.length - 1; k >= 0; k--) {
      const f = this.puffs[k];
      f.age += dt;
      if (f.age >= f.life) {
        this.pool.remove(f.id);
        this.puffs[k] = this.puffs[this.puffs.length - 1];
        this.puffs.pop();
        continue;
      }
      f.x += f.vx * dt; f.y += f.vy * dt; f.z -= f.vx * 0.4 * dt;
      const a = f.age / f.life;
      const s = f.size * (0.35 + a * 1.1) * Math.min(1, (1 - a) * 3);
      q.setFromAxisAngle(p.set(0, 1, 0), f.rot + a);
      m.compose(p.set(f.x, f.y, f.z), q, sc.set(s, s, s));
      this.pool.set(f.id, m, f.color);
    }
  }

  clear() {
    for (const f of this.puffs) this.pool.remove(f.id);
    this.puffs.length = 0;
    this.emitters.clear();
  }
}

// Short burst of dust when something is built or demolished.
Smoke.prototype.burst = function (x, z, n = 5, color = '#d9cfbf') {
  const c = new THREE.Color(color);
  for (let k = 0; k < n && this.puffs.length < this.cap; k++) {
    const a = Math.random() * Math.PI * 2;
    this.puffs.push({
      id: this.nextId++, x: x + Math.cos(a) * 0.3, y: 0.05, z: z + Math.sin(a) * 0.3,
      vy: 0.12 + Math.random() * 0.1, vx: Math.cos(a) * 0.15, age: 0, life: 0.8 + Math.random() * 0.5,
      size: 0.9 + Math.random() * 0.5, color: c, rot: a,
    });
  }
};
