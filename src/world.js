// The city's data model: terrain, tiles, money, and all edit operations.
import { N, TER, T, Z, S, SERVICES, COST, ROAD_TIERS, SVC_TIERS, ZONE_UP_COST, MAX_TIER } from './config.js';
import { mulberry32, makeNoise } from './rng.js';

const FIELDS = ['type', 'zone', 'level', 'variant', 'svc', 'tree', 'upg'];

export class World {
  constructor(seed = (Math.random() * 1e9) | 0) {
    this.n = N;
    const c = N * N;
    this.seed = seed;
    this.terrain = new Uint8Array(c);
    this.waterNear = new Uint8Array(c); // 0 = no water within 4, else 5 - distance
    this.tree = new Uint8Array(c); // 0 none, 1..3 cluster variant
    this.type = new Uint8Array(c);
    this.zone = new Uint8Array(c);
    this.level = new Uint8Array(c);
    this.variant = new Uint8Array(c);
    this.svc = new Uint8Array(c);
    // upgrades: a road's tier, a service's tier (on its anchor tile), or the
    // level a zone was paid up to
    this.upg = new Uint8Array(c);
    this.anchor = new Int32Array(c).fill(-1); // service footprint origin tile
    this.facing = new Uint8Array(c); // 0..3, which way a building faces
    this.powered = new Uint8Array(c);
    this.access = new Uint8Array(c);
    this.smog = new Float32Array(c);
    this.value = new Float32Array(c);
    this.unhappy = new Uint8Array(c);

    this.name = 'Civitas';
    this.funds = 25000;
    this.tax = 9;
    this.tick = 0;
    this.month = 0;
    this.year = 1;
    this.demand = { r: 0.6, c: 0.1, i: 0.4 };
    this.stats = { pop: 0, jobs: 0, jobsC: 0, jobsI: 0, powerCap: 0, powerUse: 0, roads: 0, bridges: 0 };
    this.lastBudget = { income: 0, expenses: 0, net: 0, items: [] };
    this.history = []; // monthly {pop, funds}
    this.rankIndex = 0;
    this.mayor = 'Mayor';
    this.politics = null; // filled in by Politics
    this.region = null; // { mode, code, id, ... } saved region membership
    this.hour = 9.5; // time of day
    // links to the outside world, set by the region and politics systems
    this.ext = { importMW: 0, exportMW: 0, commuteJobs: 0, commuteWorkers: 0, policy: null, officeItems: [], regionItems: [] };

    this.dirty = new Set();
    this.structDirty = true;
    this.undoStack = [];
    this.listeners = new Set();
  }

  idx(x, z) { return z * N + x; }
  inb(x, z) { return x >= 0 && z >= 0 && x < N && z < N; }

  mark(i) {
    this.dirty.add(i);
    const x = i % N, z = (i / N) | 0;
    if (x > 0) this.dirty.add(i - 1);
    if (x < N - 1) this.dirty.add(i + 1);
    if (z > 0) this.dirty.add(i - N);
    if (z < N - 1) this.dirty.add(i + N);
  }
  markAll() { for (let i = 0; i < N * N; i++) this.dirty.add(i); this.structDirty = true; }
  emit(type, data) { for (const f of this.listeners) f(type, data); }

  // ---------- terrain ----------
  generate() {
    const rand = mulberry32(this.seed);
    const noise = makeNoise(rand);
    const flip = rand() < 0.5;
    const side = rand() < 0.5 ? 0.2 : 0.8;
    const base = N * side;
    for (let a = 0; a < N; a++) {
      const center = base + (noise.fbm(a * 0.045, 3.7, 3) - 0.5) * N * 0.45;
      const w = 1.3 + noise(a * 0.11, 9.2) * 1.6;
      for (let b = 0; b < N; b++) {
        if (Math.abs(b - center) < w) {
          const i = flip ? this.idx(a, b) : this.idx(b, a);
          this.terrain[i] = TER.WATER;
        }
      }
    }
    // a lake or two, kept away from the middle
    for (let z = 0; z < N; z++) {
      for (let x = 0; x < N; x++) {
        const d = Math.hypot(x - N / 2, z - N / 2);
        if (d < 15) continue;
        const v = noise.fbm(x * 0.06 + 40, z * 0.06 - 20, 3);
        if (v > 0.66) this.terrain[this.idx(x, z)] = TER.WATER;
      }
    }
    // shores
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const i = this.idx(x, z);
      if (this.terrain[i] === TER.WATER) continue;
      let near = 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (this.inb(x + dx, z + dz) && this.terrain[this.idx(x + dx, z + dz)] === TER.WATER) near = 1;
      }
      if (near) this.terrain[i] = TER.SAND;
    }
    this.computeWaterNear();
    // forests
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const i = this.idx(x, z);
      if (this.terrain[i] !== TER.GRASS) continue;
      const f = noise.fbm(x * 0.08 + 100, z * 0.08 + 7, 3);
      const r = rand();
      if ((f > 0.56 && r < (f - 0.5) * 3.2) || r < 0.025) this.tree[i] = 1 + ((rand() * 3) | 0);
    }
    this.markAll();
  }

  computeWaterNear() {
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      let best = 0;
      for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
        const xx = x + dx, zz = z + dz;
        if (!this.inb(xx, zz) || this.terrain[this.idx(xx, zz)] !== TER.WATER) continue;
        const d = Math.max(Math.abs(dx), Math.abs(dz));
        best = Math.max(best, 5 - d);
      }
      this.waterNear[this.idx(x, z)] = best;
    }
  }

  // ---------- queries ----------
  isRoad(i) { return this.type[i] === T.ROAD; }
  roadAt(x, z) { return this.inb(x, z) && this.type[this.idx(x, z)] === T.ROAD; }
  isBuilt(i) { return this.type[i] === T.SVC || (this.type[i] === T.ZONE && this.level[i] > 0); }

  roadMask(x, z) {
    // bit 0 = +x, 1 = +z, 2 = -x, 3 = -z
    return (this.roadAt(x + 1, z) ? 1 : 0) | (this.roadAt(x, z + 1) ? 2 : 0) |
      (this.roadAt(x - 1, z) ? 4 : 0) | (this.roadAt(x, z - 1) ? 8 : 0);
  }

  // facing: 0 = +z, 1 = +x, 2 = -z, 3 = -x (direction of the front door)
  pickFacing(x, z, rnd = Math.random()) {
    const opts = [];
    if (this.roadAt(x, z + 1)) opts.push(0);
    if (this.roadAt(x + 1, z)) opts.push(1);
    if (this.roadAt(x, z - 1)) opts.push(2);
    if (this.roadAt(x - 1, z)) opts.push(3);
    if (!opts.length) {
      // look a bit further
      for (let d = 2; d <= 3 && !opts.length; d++) {
        if (this.roadAt(x, z + d)) opts.push(0);
        if (this.roadAt(x + d, z)) opts.push(1);
        if (this.roadAt(x, z - d)) opts.push(2);
        if (this.roadAt(x - d, z)) opts.push(3);
      }
    }
    if (!opts.length) return (rnd * 4) | 0;
    return opts[(rnd * opts.length) | 0];
  }

  // ---------- edit planning ----------
  // Each plan returns {ops:[{i, kind, cost, ok}], cost}
  planRoad(tiles) {
    const ops = [];
    let cost = 0;
    for (const i of tiles) {
      const t = this.type[i];
      let ok = t === T.EMPTY || (t === T.ZONE && this.level[i] === 0) || t === T.ROAD;
      const c = t === T.ROAD ? 0 : (this.terrain[i] === TER.WATER ? COST.bridge : COST.road);
      if (!ok) { ops.push({ i, ok: false, cost: 0 }); continue; }
      ops.push({ i, ok: true, cost: c });
      cost += c;
    }
    return { ops, cost };
  }

  planZone(tiles, zone) {
    const ops = [];
    let cost = 0;
    for (const i of tiles) {
      const t = this.type[i];
      const land = this.terrain[i] !== TER.WATER;
      const ok = land && (t === T.EMPTY || (t === T.ZONE && this.level[i] === 0));
      const same = t === T.ZONE && this.zone[i] === zone;
      const c = ok && !same ? COST.zone + (this.tree[i] ? COST.tree : 0) : 0;
      ops.push({ i, ok: ok, cost: c });
      cost += c;
    }
    return { ops, cost };
  }

  planService(x, z, s) {
    const def = SERVICES[s];
    const ops = [];
    let ok = true;
    let cost = def.cost;
    for (let dz = 0; dz < def.size; dz++) for (let dx = 0; dx < def.size; dx++) {
      const xx = x + dx, zz = z + dz;
      if (!this.inb(xx, zz)) { ok = false; continue; }
      const i = this.idx(xx, zz);
      const t = this.type[i];
      const good = this.terrain[i] !== TER.WATER && (t === T.EMPTY || (t === T.ZONE && this.level[i] === 0));
      if (!good) ok = false;
      if (this.tree[i]) cost += COST.tree;
      ops.push({ i, ok: good, cost: 0 });
    }
    if (s === S.CAPITOL && this.svc.some((v, i) => v === S.CAPITOL && this.type[i] === T.SVC)) ok = false;
    if (!ok) for (const o of ops) o.ok = false;
    return { ops, cost: ok ? cost : 0, ok };
  }

  planBulldoze(tiles) {
    const ops = [];
    const seen = new Set();
    let cost = 0;
    for (const i0 of tiles) {
      let list = [i0];
      if (this.type[i0] === T.SVC) list = this.footprint(this.anchor[i0]);
      for (const i of list) {
        if (seen.has(i)) continue;
        seen.add(i);
        let c = 0;
        if (this.type[i] !== T.EMPTY) c = COST.bulldoze;
        else if (this.tree[i]) c = COST.tree;
        ops.push({ i, ok: c > 0, cost: c });
        cost += c;
      }
    }
    return { ops, cost };
  }

  footprint(a) {
    const s = SERVICES[this.svc[a]];
    const ax = a % N, az = (a / N) | 0;
    const out = [];
    for (let dz = 0; dz < s.size; dz++) for (let dx = 0; dx < s.size; dx++) out.push(this.idx(ax + dx, az + dz));
    return out;
  }

  // ---------- applying edits ----------
  snapshot(list) {
    return list.map((i) => ({ i, type: this.type[i], zone: this.zone[i], level: this.level[i], variant: this.variant[i], svc: this.svc[i], tree: this.tree[i], upg: this.upg[i], anchor: this.anchor[i], facing: this.facing[i] }));
  }

  restore(snap) {
    for (const s of snap) {
      for (const f of FIELDS) this[f][s.i] = s[f];
      this.anchor[s.i] = s.anchor;
      this.facing[s.i] = s.facing;
      this.unhappy[s.i] = 0;
      this.mark(s.i);
    }
    this.structDirty = true;
  }

  commit(label, plan, applyFn, { free = false, undoable = true } = {}) {
    const ops = plan.ops.filter((o) => o.ok);
    if (!ops.length) return { ok: false, reason: 'nothing' };
    if (!free && plan.cost > this.funds) return { ok: false, reason: 'funds' };
    let touched = ops.map((o) => o.i);
    // bulldozing a service touches its whole footprint
    const extra = [];
    for (const i of touched) if (this.type[i] === T.SVC) extra.push(...this.footprint(this.anchor[i]));
    touched = [...new Set([...touched, ...extra])];
    const snap = this.snapshot(touched);
    applyFn(ops);
    if (!free) this.funds -= plan.cost;
    if (undoable) {
      this.undoStack.push({ label, snap, cost: free ? 0 : plan.cost, tick: this.tick });
      if (this.undoStack.length > 30) this.undoStack.shift();
    }
    this.structDirty = true;
    this.emit('edit', { label, cost: plan.cost });
    return { ok: true, cost: plan.cost };
  }

  undo() {
    const u = this.undoStack.pop();
    if (!u) return null;
    this.restore(u.snap);
    this.funds += u.cost;
    this.emit('edit', { label: 'undo' });
    return u;
  }

  clearTile(i) {
    this.type[i] = T.EMPTY; this.zone[i] = 0; this.level[i] = 0; this.svc[i] = 0; this.upg[i] = 0;
    this.anchor[i] = -1; this.unhappy[i] = 0;
    this.mark(i);
  }

  doRoad(ops) {
    for (const { i } of ops) {
      if (this.type[i] === T.ROAD) continue;
      this.clearTile(i);
      this.tree[i] = 0;
      this.type[i] = T.ROAD;
      this.mark(i);
    }
    // neighbouring houses may now want to face the new road
  }

  doZone(ops, zone) {
    for (const { i } of ops) {
      this.clearTile(i);
      this.tree[i] = 0;
      this.type[i] = T.ZONE;
      this.zone[i] = zone;
      this.variant[i] = (Math.random() * 255) | 0;
      this.mark(i);
    }
  }

  doService(x, z, s) {
    const def = SERVICES[s];
    const a = this.idx(x, z);
    for (let dz = 0; dz < def.size; dz++) for (let dx = 0; dx < def.size; dx++) {
      const i = this.idx(x + dx, z + dz);
      this.clearTile(i);
      this.tree[i] = 0;
      this.type[i] = T.SVC;
      this.svc[i] = s;
      this.anchor[i] = a;
      this.variant[i] = (Math.random() * 255) | 0;
    }
    this.facing[a] = this.pickFacingArea(x, z, def.size);
    this.mark(a);
  }

  pickFacingArea(x, z, size) {
    for (let k = 0; k < size; k++) {
      if (this.roadAt(x + k, z + size)) return 0;
      if (this.roadAt(x + size, z + k)) return 1;
      if (this.roadAt(x + k, z - 1)) return 2;
      if (this.roadAt(x - 1, z + k)) return 3;
    }
    return 0;
  }

  doBulldoze(ops) {
    for (const { i } of ops) {
      if (this.type[i] === T.SVC) {
        for (const j of this.footprint(this.anchor[i])) this.clearTile(j);
      } else if (this.type[i] !== T.EMPTY) {
        this.clearTile(i);
      } else if (this.tree[i]) {
        this.tree[i] = 0;
        this.mark(i);
      }
    }
  }

  // ---------- upgrades ----------
  // What an upgrade at tile i would do: the thing's own tile (a service's
  // anchor), its kind, current and next tier, the cost, and why not if it
  // cannot be done. Null where there is nothing to upgrade.
  upgradeInfo(i) {
    const t = this.type[i];
    if (t === T.ROAD) {
      const tier = Math.min(MAX_TIER, this.upg[i]), bridge = this.terrain[i] === TER.WATER;
      if (tier >= MAX_TIER) return { i, kind: 'road', tier, max: MAX_TIER, bridge, cost: 0, why: 'Fully upgraded' };
      const nx = ROAD_TIERS[tier + 1];
      return { i, kind: 'road', tier, max: MAX_TIER, bridge, to: tier + 1, name: nx.name, cost: bridge ? nx.bridgeCost : nx.cost };
    }
    if (t === T.ZONE) {
      const L = this.level[i], z = this.zone[i];
      if (L >= 3) return { i, kind: 'zone', tier: L, max: 3, cost: 0, why: 'Fully built up' };
      const info = { i, kind: 'zone', tier: L, max: 3, to: L + 1, cost: ZONE_UP_COST[z][L + 1] };
      if (!this.access[i]) info.why = 'Needs a road within reach first';
      else if (!this.powered[i]) info.why = 'Needs power first';
      return info;
    }
    if (t === T.SVC) {
      const a = this.anchor[i], s = this.svc[a], tier = Math.min(MAX_TIER, this.upg[a]);
      if (tier >= MAX_TIER) return { i: a, kind: 'svc', svc: s, tier, max: MAX_TIER, cost: 0, why: 'Fully upgraded' };
      const nx = SVC_TIERS[s][tier + 1];
      return { i: a, kind: 'svc', svc: s, tier, max: MAX_TIER, to: tier + 1, name: nx.title, cost: nx.cost };
    }
    return null;
  }

  // One step up for everything on the given tiles (a service once).
  planUpgrade(tiles) {
    const ops = [];
    const seen = new Set();
    let cost = 0;
    for (const i0 of tiles) {
      const u = this.upgradeInfo(i0);
      if (!u || seen.has(u.i)) continue;
      seen.add(u.i);
      const ok = !u.why;
      ops.push({ i: u.i, ok, cost: ok ? u.cost : 0, to: u.to, why: u.why, kind: u.kind });
      if (ok) cost += u.cost;
    }
    return { ops, cost };
  }

  // Bring the whole straight street through road tile i up to the next tier
  // of tile i: every tile of the run that is below it, crossings included.
  planStreet(i) {
    const run = this.streetRun(i);
    const to = Math.min(MAX_TIER, this.upg[i] + 1);
    const ops = [];
    let cost = 0;
    for (const j of run) {
      if (this.upg[j] >= to) continue;
      const bridge = this.terrain[j] === TER.WATER;
      let c = 0;
      for (let t = this.upg[j] + 1; t <= to; t++) c += bridge ? ROAD_TIERS[t].bridgeCost : ROAD_TIERS[t].cost;
      ops.push({ i: j, ok: true, cost: c, to, kind: 'road' });
      cost += c;
    }
    return { ops, cost, to };
  }

  // The straight run of road through tile i, along the way it mostly runs.
  streetRun(i) {
    if (this.type[i] !== T.ROAD) return [];
    const x = i % N, z = (i / N) | 0;
    const walk = (dx, dz) => {
      const out = [];
      for (let k = 1; this.roadAt(x + dx * k, z + dz * k); k++) out.push(this.idx(x + dx * k, z + dz * k));
      return out;
    };
    const ax = [...walk(-1, 0).reverse(), i, ...walk(1, 0)];
    const az = [...walk(0, -1).reverse(), i, ...walk(0, 1)];
    return az.length > ax.length ? az : ax;
  }

  doUpgrade(ops) {
    for (const o of ops) {
      if (!o.to) continue;
      const i = o.i;
      if (this.type[i] === T.ZONE) {
        const prev = this.level[i];
        this.level[i] = o.to;
        this.upg[i] = o.to;
        this.unhappy[i] = 0;
        this.variant[i] = (Math.random() * 255) | 0;
        if (prev === 0) this.facing[i] = this.pickFacing(i % N, (i / N) | 0);
      } else {
        this.upg[i] = o.to;
      }
      this.mark(i);
    }
  }

  // ---------- save / load ----------
  serialize() {
    const enc = (arr) => {
      const u8 = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
      let s = '';
      for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
      return btoa(s);
    };
    return JSON.stringify({
      v: 2, n: N, seed: this.seed, name: this.name, funds: this.funds, tax: this.tax,
      mayor: this.mayor, politics: this.politics, region: this.region, hour: this.hour,
      tick: this.tick, month: this.month, year: this.year, demand: this.demand, history: this.history,
      rankIndex: this.rankIndex, lastBudget: this.lastBudget,
      terrain: enc(this.terrain), tree: enc(this.tree), type: enc(this.type), zone: enc(this.zone),
      level: enc(this.level), variant: enc(this.variant), svc: enc(this.svc), anchor: enc(this.anchor),
      facing: enc(this.facing), upg: enc(this.upg),
    });
  }

  static deserialize(json) {
    const d = JSON.parse(json);
    if ((d.v !== 1 && d.v !== 2) || d.n !== N) throw new Error('Incompatible save');
    const w = new World(d.seed);
    const dec = (s, Ctor) => {
      const bin = atob(s);
      const u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      return new Ctor(u8.buffer);
    };
    for (const k of ['terrain', 'tree', 'type', 'zone', 'level', 'variant', 'svc', 'facing']) w[k].set(dec(d[k], Uint8Array));
    w.anchor.set(dec(d.anchor, Int32Array));
    if (d.upg) w.upg.set(dec(d.upg, Uint8Array)); // saves from before upgrades have none
    Object.assign(w, {
      name: d.name, funds: d.funds, tax: d.tax, tick: d.tick, month: d.month, year: d.year,
      demand: d.demand, history: d.history || [], rankIndex: d.rankIndex || 0, lastBudget: d.lastBudget || w.lastBudget,
      mayor: typeof d.mayor === 'string' && d.mayor ? d.mayor : 'Mayor', politics: d.politics || null, region: d.region || null,
      hour: typeof d.hour === 'number' ? d.hour : 9.5,
    });
    w.computeWaterNear();
    w.markAll();
    return w;
  }
}

export { T, Z, S, TER };
