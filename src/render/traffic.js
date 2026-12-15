// Little cars that wander the road network, keeping to the right lane and
// curving through junctions.
import * as THREE from 'three';
import { N, T, ROAD_TIERS, MAX_TIER } from '../config.js';
import { Pool } from './pool.js';

const DX = [1, 0, -1, 0];
const DZ = [0, 1, 0, -1];
const LANE = 0.15;
const COLORS = ['#e94b3c', '#f2f2f2', '#2f6fd6', '#f5c242', '#3a3f47', '#3fae6a', '#9aa3ad', '#f08a3c', '#7d4fc7'].map((c) => new THREE.Color(c));

const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const up = new THREE.Vector3(0, 1, 0);
const p = new THREE.Vector3();
const s = new THREE.Vector3(1, 1, 1);

export class Traffic {
  constructor(world, geo, material) {
    this.w = world;
    this.pool = new Pool(geo, material, 256, { colors: true, receive: false });
    this.cars = [];
    this.roads = [];
    this.nextId = 1;
    this.target = 0;
  }

  setRoads(list) { this.roads = list; }

  conn(i) {
    const w = this.w, x = i % N, z = (i / N) | 0;
    const out = [];
    for (let d = 0; d < 4; d++) {
      const xx = x + DX[d], zz = z + DZ[d];
      if (xx >= 0 && zz >= 0 && xx < N && zz < N && w.type[zz * N + xx] === T.ROAD) out.push(d);
    }
    return out;
  }

  chooseOut(i, dirIn) {
    const c = this.conn(i);
    if (!c.length) return -1;
    const fwd = c.filter((d) => d !== (dirIn + 2) % 4);
    const opts = fwd.length ? fwd : c;
    // prefer going straight a little
    if (opts.includes(dirIn) && Math.random() < 0.45) return dirIn;
    return opts[(Math.random() * opts.length) | 0];
  }

  spawn() {
    if (!this.roads.length) return;
    for (let tries = 0; tries < 4; tries++) {
      const i = this.roads[(Math.random() * this.roads.length) | 0];
      if (this.w.type[i] !== T.ROAD) continue;
      const c = this.conn(i);
      if (!c.length) continue;
      const out = c[(Math.random() * c.length) | 0];
      const car = {
        id: this.nextId++, tile: i, dirIn: out, dirOut: out, t: 0.5,
        speed: 1.1 + Math.random() * 0.7,
        color: COLORS[(Math.random() * COLORS.length) | 0],
      };
      this.prepare(car);
      this.cars.push(car);
      return;
    }
  }

  prepare(car) {
    const x = car.tile % N, z = (car.tile / N) | 0;
    const cx = x - N / 2 + 0.5, cz = z - N / 2 + 0.5;
    const h = car.dirIn, o = car.dirOut;
    // right of heading (dx,dz) is (-dz, dx)
    const rhx = -DZ[h], rhz = DX[h], rox = -DZ[o], roz = DX[o];
    car.p0x = cx - DX[h] * 0.5 + rhx * LANE; car.p0z = cz - DZ[h] * 0.5 + rhz * LANE;
    car.p2x = cx + DX[o] * 0.5 + rox * LANE; car.p2z = cz + DZ[o] * 0.5 + roz * LANE;
    if (o === h) { car.p1x = cx + rhx * LANE; car.p1z = cz + rhz * LANE; }
    else if (o === (h + 2) % 4) { car.p1x = cx + DX[h] * 0.1; car.p1z = cz + DZ[h] * 0.1; }
    else { car.p1x = cx + (rhx + rox) * LANE; car.p1z = cz + (rhz + roz) * LANE; }
    const l1 = Math.hypot(car.p1x - car.p0x, car.p1z - car.p0z);
    const l2 = Math.hypot(car.p2x - car.p1x, car.p2z - car.p1z);
    car.len = Math.max(0.2, (l1 + l2) * 0.92);
  }

  update(dt, desired) {
    this.target = Math.min(desired, this.roads.length * 0.6, 700) | 0;
    if (this.cars.length < this.target) for (let k = 0; k < 3 && this.cars.length < this.target; k++) this.spawn();
    while (this.cars.length > this.target + 4) this.kill(this.cars.length - 1);
    const w = this.w;
    for (let k = this.cars.length - 1; k >= 0; k--) {
      const car = this.cars[k];
      if (w.type[car.tile] !== T.ROAD) { this.kill(k); continue; }
      car.t += (car.speed * ROAD_TIERS[Math.min(MAX_TIER, w.upg[car.tile])].speed * dt) / car.len; // faster on avenues
      while (car.t >= 1) {
        car.t -= 1;
        const x = car.tile % N, z = (car.tile / N) | 0;
        const nx = x + DX[car.dirOut], nz = z + DZ[car.dirOut];
        if (nx < 0 || nz < 0 || nx >= N || nz >= N || w.type[nz * N + nx] !== T.ROAD) { car.dead = true; break; }
        car.tile = nz * N + nx;
        car.dirIn = car.dirOut;
        car.dirOut = this.chooseOut(car.tile, car.dirIn);
        if (car.dirOut < 0) { car.dead = true; break; }
        this.prepare(car);
      }
      if (car.dead) { this.kill(k); continue; }
      const t = car.t, u = 1 - t;
      const px = u * u * car.p0x + 2 * u * t * car.p1x + t * t * car.p2x;
      const pz = u * u * car.p0z + 2 * u * t * car.p1z + t * t * car.p2z;
      const dx = 2 * u * (car.p1x - car.p0x) + 2 * t * (car.p2x - car.p1x);
      const dz = 2 * u * (car.p1z - car.p0z) + 2 * t * (car.p2z - car.p1z);
      q.setFromAxisAngle(up, Math.atan2(dx, dz));
      p.set(px, 0.02, pz);
      m.compose(p, q, s);
      this.pool.set(car.id, m, car.color);
    }
  }

  kill(k) {
    const car = this.cars[k];
    this.pool.remove(car.id);
    this.cars[k] = this.cars[this.cars.length - 1];
    this.cars.pop();
  }

  clear() {
    for (const c of this.cars) this.pool.remove(c.id);
    this.cars.length = 0;
  }
}
