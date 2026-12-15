// City simulation: road access, power grid, pollution, land value, demand,
// building growth and the monthly budget.
import { N, T, Z, S, TER, ZONE_STATS, SERVICES, SVC_TIERS, ROAD_TIERS, MAX_TIER, TICKS_PER_MONTH, RANKS } from './config.js';

const MIN_VALUE = { [Z.R]: [0, 4, 36, 58], [Z.C]: [0, 6, 38, 58], [Z.I]: [0, 0, 0, 0] };
const MIN_POP = { [Z.R]: [0, 0, 120, 700], [Z.C]: [0, 0, 250, 1400], [Z.I]: [0, 0, 180, 1100] };
const SERVICE_USE = { [S.SCHOOL]: 6, [S.CAPITOL]: 10 };
const MAX_REACH = ROAD_TIERS[MAX_TIER].reach;
const roadTier = (w, i) => ROAD_TIERS[Math.min(MAX_TIER, w.upg[i])];
const svcTier = (w, a) => SVC_TIERS[w.svc[a]][Math.min(MAX_TIER, w.upg[a])];

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class Sim {
  constructor(world) {
    this.w = world;
    const c = N * N;
    this.dist = new Uint8Array(c);
    this.queue = new Int32Array(c);
    this.seen = new Uint8Array(c);
    this.treeCount = new Uint8Array(c);
    this.advice = {};
    this.refresh();
  }

  // Recompute every derived map without advancing time.
  refresh() {
    this.computeAccess();
    this.computePower();
    this.computeSmogAndValue();
    this.totals();
    this.w.structDirty = false;
  }

  step() {
    const w = this.w;
    w.tick++;
    if (w.structDirty) { this.computeAccess(); w.structDirty = false; }
    this.computePower();
    if (w.tick % 3 === 0) this.computeSmogAndValue();
    this.totals();
    this.updateDemand();
    this.grow();
    if (w.tick % TICKS_PER_MONTH === 0) this.endMonth();
  }

  // Zones count as reached within a road's reach (3 tiles, more for
  // upgraded roads). A road starts with a head start of MAX_REACH - reach,
  // and the flood goes out in rings.
  computeAccess() {
    const w = this.w, dist = this.dist;
    dist.fill(255);
    const rings = Array.from({ length: MAX_REACH + 1 }, () => []);
    for (let i = 0; i < N * N; i++) {
      if (w.type[i] !== T.ROAD) continue;
      const d = MAX_REACH - roadTier(w, i).reach;
      dist[i] = d;
      rings[d].push(i);
    }
    for (let d = 0; d < MAX_REACH; d++) {
      const next = rings[d + 1];
      for (const i of rings[d]) {
        if (dist[i] !== d) continue;
        const x = i % N, z = (i / N) | 0;
        if (x > 0 && dist[i - 1] > d + 1) { dist[i - 1] = d + 1; next.push(i - 1); }
        if (x < N - 1 && dist[i + 1] > d + 1) { dist[i + 1] = d + 1; next.push(i + 1); }
        if (z > 0 && dist[i - N] > d + 1) { dist[i - N] = d + 1; next.push(i - N); }
        if (z < N - 1 && dist[i + N] > d + 1) { dist[i + N] = d + 1; next.push(i + N); }
      }
    }
    for (let i = 0; i < N * N; i++) w.access[i] = dist[i] <= MAX_REACH ? 1 : 0;
  }

  powerNeed(i) {
    const w = this.w;
    if (w.type[i] === T.ZONE) return ZONE_STATS[w.zone[i]].power[w.level[i]];
    if (w.type[i] === T.SVC && w.anchor[i] === i) return SERVICE_USE[w.svc[i]] || 0;
    return 0;
  }

  computePower() {
    const w = this.w, seen = this.seen, q = this.queue, ext = w.ext;
    seen.fill(0);
    w.powered.fill(0);
    const grids = [];
    let tail = 0;
    const flood = (start, plants) => {
      let head = tail, cap = 0;
      const from = tail;
      q[tail++] = start; seen[start] = 1;
      while (head < tail) {
        const i = q[head++];
        if (plants && w.type[i] === T.SVC && w.anchor[i] === i) cap += svcTier(w, i).power;
        const x = i % N, z = (i / N) | 0;
        if (x > 0) visit(i - 1);
        if (x < N - 1) visit(i + 1);
        if (z > 0) visit(i - N);
        if (z < N - 1) visit(i + N);
      }
      grids.push({ from, to: tail, cap });
    };
    const visit = (j) => {
      if (seen[j] || w.type[j] === T.EMPTY) return;
      seen[j] = 1; q[tail++] = j;
    };
    for (let a = 0; a < N * N; a++) {
      if (w.type[a] !== T.SVC || w.anchor[a] !== a || seen[a]) continue;
      if (!SERVICES[w.svc[a]].power) continue;
      flood(a, true);
    }
    // power bought from neighbours feeds the biggest grid; with no plant at
    // all it comes in over the largest road network
    const imp = ext.importMW || 0, exp = ext.exportMW || 0;
    let main = null;
    for (const g of grids) if (!main || g.cap > main.cap) main = g;
    if (imp > 0 && !main) {
      for (let i = 0; i < N * N; i++) {
        if (seen[i] || w.type[i] !== T.ROAD) continue;
        flood(i, false);
        const g = grids[grids.length - 1];
        if (!main || g.to - g.from > main.to - main.from) main = g;
      }
    }
    if (main) main.cap = Math.max(0, main.cap + imp - exp);
    // hand out power nearest-first
    let capTotal = 0, needTotal = 0, served = 0;
    for (const g of grids) {
      let used = 0;
      for (let k = g.from; k < g.to; k++) {
        const i = q[k];
        const need = this.powerNeed(i);
        needTotal += need;
        if (used + need <= g.cap) { used += need; w.powered[i] = 1; }
      }
      capTotal += g.cap; served += used;
    }
    // demand from buildings on no grid at all
    for (let i = 0; i < N * N; i++) if (!seen[i] && w.type[i] !== T.EMPTY) needTotal += this.powerNeed(i);
    w.stats.powerCap = capTotal;
    w.stats.powerUse = needTotal;
    w.stats.powerServed = served;
    w.stats.powerOwn = capTotal - (main ? imp - exp : 0);
  }

  computeSmogAndValue() {
    const w = this.w, smog = w.smog, val = w.value, tc = this.treeCount;
    smog.fill(0);
    const green = w.ext.policy === 'green' ? 0.8 : 1;
    const traffic = (0.3 + Math.min(1.2, w.stats.pop / 6000)) * green;
    const R = 5;
    const spread = (i, e, r) => {
      const x = i % N, z = (i / N) | 0;
      for (let dz = -r; dz <= r; dz++) {
        const zz = z + dz;
        if (zz < 0 || zz >= N) continue;
        for (let dx = -r; dx <= r; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= N) continue;
          const d = Math.sqrt(dx * dx + dz * dz);
          if (d > r) continue;
          smog[zz * N + xx] += e * (1 - d / (r + 1));
        }
      }
    };
    for (let i = 0; i < N * N; i++) {
      const t = w.type[i];
      if (t === T.ZONE && w.level[i]) {
        const e = ZONE_STATS[w.zone[i]].smog[w.level[i]];
        if (e) spread(i, e * 0.5 * green, R);
      } else if (t === T.SVC) {
        const e = svcTier(w, w.anchor[i]).smog;
        if (e) spread(i, e * 0.5 * green, 6);
      } else if (t === T.ROAD) {
        spread(i, traffic * roadTier(w, i).fumes, 1);
      }
    }
    // trees nearby
    tc.fill(0);
    for (let i = 0; i < N * N; i++) {
      if (!w.tree[i]) continue;
      const x = i % N, z = (i / N) | 0;
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
        const xx = x + dx, zz = z + dz;
        if (xx >= 0 && zz >= 0 && xx < N && zz < N && tc[zz * N + xx] < 250) tc[zz * N + xx]++;
      }
    }
    // land value
    const size = Math.min(16, w.stats.pop / 300);
    for (let i = 0; i < N * N; i++) {
      smog[i] = Math.min(100, smog[i]);
      if (w.terrain[i] === TER.WATER) { val[i] = 0; continue; }
      val[i] = 26 + w.waterNear[i] * 4 + Math.min(9, tc[i] * 1.5) + size - smog[i] * 0.8;
    }
    // upgraded roads: trees and lamps make the next few tiles nicer
    for (let i = 0; i < N * N; i++) {
      if (w.type[i] !== T.ROAD || !w.upg[i]) continue;
      const v = roadTier(w, i).value;
      const x = i % N, z = (i / N) | 0;
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
        const xx = x + dx, zz = z + dz;
        if (xx < 0 || zz < 0 || xx >= N || zz >= N) continue;
        const d = Math.max(Math.abs(dx), Math.abs(dz));
        val[zz * N + xx] += v * (1 - d / 3) * 0.5; // neighbouring roads overlap, so half each
      }
    }
    for (let a = 0; a < N * N; a++) {
      if (w.type[a] !== T.SVC || w.anchor[a] !== a) continue;
      const st = svcTier(w, a);
      if (!st.radius) continue;
      const r = st.radius, bonus = st.bonus;
      const sz = st.size;
      const cx = (a % N) + (sz - 1) / 2, cz = ((a / N) | 0) + (sz - 1) / 2;
      for (let z = Math.max(0, Math.floor(cz - r)); z <= Math.min(N - 1, Math.ceil(cz + r)); z++) {
        for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(N - 1, Math.ceil(cx + r)); x++) {
          const d = Math.hypot(x - cx, z - cz);
          if (d <= r) val[z * N + x] += bonus * (1 - d / (r + 1));
        }
      }
    }
    for (let i = 0; i < N * N; i++) val[i] = clamp(val[i], 0, 100);
  }

  shoppers(i) {
    // residential intensity around a shop
    const w = this.w;
    const x = i % N, z = (i / N) | 0;
    let s = 0;
    for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
      const xx = x + dx, zz = z + dz;
      if (xx < 0 || zz < 0 || xx >= N || zz >= N) continue;
      const j = zz * N + xx;
      if (w.type[j] === T.ZONE && w.zone[j] === Z.R) s += w.level[j];
    }
    return Math.min(24, s * 1.1);
  }

  effectiveValue(i) {
    const w = this.w;
    return w.zone[i] === Z.C ? clamp(w.value[i] * 0.75 + this.shoppers(i), 0, 100) : w.value[i];
  }

  totals() {
    const w = this.w;
    let pop = 0, jobsC = 0, jobsI = 0, roads = 0, bridges = 0;
    for (let i = 0; i < N * N; i++) {
      const t = w.type[i];
      if (t === T.ZONE) {
        const st = ZONE_STATS[w.zone[i]], L = w.level[i];
        pop += st.pop[L];
        if (w.zone[i] === Z.C) jobsC += st.jobs[L]; else jobsI += st.jobs[L];
      } else if (t === T.ROAD) {
        if (w.terrain[i] === TER.WATER) bridges++; else roads++;
      }
    }
    Object.assign(w.stats, { pop, jobsC, jobsI, jobs: jobsC + jobsI, roads, bridges });
  }

  updateDemand() {
    const w = this.w;
    const { pop, jobsC, jobsI } = w.stats;
    const ext = w.ext;
    const jobs = jobsC + jobsI + (ext.commuteJobs || 0);
    const workers = pop * 0.5 + (ext.commuteWorkers || 0);
    const taxAdj = (w.tax - 9) * 0.04;
    const rT = jobs * 2.6 + 120;
    const iT = 30 + workers * 0.62;
    const cT = pop * 0.24;
    const r = (rT - pop) / Math.max(60, rT * 0.6);
    let c = (cT - jobsC) / Math.max(20, cT * 0.6);
    let i = (iT - jobsI) / Math.max(30, iT * 0.6);
    if (ext.policy === 'industry') i += 0.15;
    if (ext.policy === 'tourism') c += 0.12;
    const k = 0.08;
    w.demand.r += (clamp(r - taxAdj, -1, 1) - w.demand.r) * k;
    w.demand.i += (clamp(i - taxAdj, -1, 1) - w.demand.i) * k;
    w.demand.c += (clamp(c - taxAdj, -1, 1) - w.demand.c) * k;
  }

  grow() {
    const w = this.w, pop = w.stats.pop;
    const dem = { [Z.R]: w.demand.r, [Z.C]: w.demand.c, [Z.I]: w.demand.i };
    for (let i = 0; i < N * N; i++) {
      if (w.type[i] !== T.ZONE) continue;
      const z = w.zone[i], L = w.level[i], d = dem[z];
      const ok = w.powered[i] && w.access[i];
      if (!ok) {
        if (L > 0 && ++w.unhappy[i] > 18 && Math.random() < 0.12) this.setLevel(i, L - 1);
        continue;
      }
      w.unhappy[i] = 0;
      const v = this.effectiveValue(i);
      if (L === 0) {
        if (d > 0 && v >= MIN_VALUE[z][1] && Math.random() < 0.015 + d * 0.09) this.setLevel(i, 1);
        continue;
      }
      if (L < 3 && d > 0.05 && v >= MIN_VALUE[z][L + 1] && pop >= MIN_POP[z][L + 1] &&
        Math.random() < 0.002 + d * 0.022) {
        this.setLevel(i, L + 1);
        continue;
      }
      // levels the city paid for stay, whatever demand and land value do
      if (L > w.upg[i] && ((d < -0.4 && Math.random() < 0.006) || (v < MIN_VALUE[z][L] - 12 && Math.random() < 0.008))) {
        this.setLevel(i, L - 1);
      }
    }
  }

  setLevel(i, L) {
    const w = this.w;
    const prev = w.level[i];
    w.level[i] = L;
    w.unhappy[i] = 0;
    if (w.upg[i] > L) w.upg[i] = L;
    if (L > prev) w.variant[i] = (Math.random() * 255) | 0;
    if (prev === 0 && L > 0) w.facing[i] = w.pickFacing(i % N, (i / N) | 0);
    w.mark(i);
  }

  budget() {
    const w = this.w, s = w.stats;
    const income = Math.round((s.pop + s.jobs * 0.8) * w.tax * 0.03);
    const items = [{ label: 'Taxes', amount: income }];
    const roadMul = w.ext.policy === 'roads' ? 0.5 : 1;
    let roads = 0;
    for (let i = 0; i < N * N; i++) {
      if (w.type[i] !== T.ROAD) continue;
      const rt = roadTier(w, i);
      roads += w.terrain[i] === TER.WATER ? rt.bridgeUpkeep : rt.upkeep;
    }
    const roadCost = Math.round(roads * roadMul);
    if (roadCost) items.push({ label: 'Road upkeep', amount: -roadCost });
    const svc = {};
    for (let a = 0; a < N * N; a++) {
      if (w.type[a] !== T.SVC || w.anchor[a] !== a) continue;
      const def = svcTier(w, a);
      svc[def.name] = (svc[def.name] || 0) + def.upkeep;
    }
    let expenses = roadCost;
    for (const [label, amount] of Object.entries(svc)) { items.push({ label, amount: -amount }); expenses += amount; }
    let other = 0;
    for (const it of [...(w.ext.officeItems || []), ...(w.ext.regionItems || [])]) {
      if (!it.amount) continue;
      items.push({ label: it.label, amount: Math.round(it.amount) });
      other += Math.round(it.amount);
    }
    return { income, expenses, net: income - expenses + other, items };
  }

  endMonth() {
    const w = this.w;
    const b = this.budget();
    w.funds += b.net;
    w.lastBudget = b;
    w.month++;
    if (w.month >= 12) { w.month = 0; w.year++; }
    w.history.push({ pop: w.stats.pop, funds: Math.round(w.funds) });
    if (w.history.length > 240) w.history.shift();
    // rank
    let r = 0;
    for (let k = 0; k < RANKS.length; k++) if (w.stats.pop >= RANKS[k][0]) r = k;
    if (r > w.rankIndex) { w.rankIndex = r; w.emit('rank', RANKS[r][1]); }
    this.adviseMonthly();
    w.emit('month', b);
  }

  adviseMonthly() {
    const w = this.w, s = w.stats;
    const say = (key, text, every = 6) => {
      const last = this.advice[key] ?? -99;
      const now = w.year * 12 + w.month;
      if (now - last >= every) { this.advice[key] = now; w.emit('advice', text); }
    };
    let zoned = 0, noRoad = 0, noPower = 0;
    for (let i = 0; i < N * N; i++) {
      if (w.type[i] !== T.ZONE) continue;
      zoned++;
      if (!w.access[i]) noRoad++;
      else if (!w.powered[i]) noPower++;
    }
    if (w.funds < 0) say('debt', 'The treasury is empty. Raise taxes or bulldoze costly services.', 3);
    if (zoned && s.powerCap === 0) say('nopower', 'Nothing will grow without power. Build a power plant and connect it with a road.', 4);
    else if (s.powerUse > s.powerCap) say('brownout', 'Demand is higher than supply: some buildings are dark. Build more power.', 4);
    else if (noPower > 6) say('offgrid', `${noPower} zoned tiles are not connected to the power grid.`, 8);
    if (noRoad > 6) say('noroad', `${noRoad} zoned tiles are more than 3 tiles from a road.`, 8);
    if (w.demand.c > 0.5 && s.pop > 150) say('cdemand', 'Residents want places to shop. Zone some commercial.', 10);
    if (w.demand.i > 0.6 && s.pop > 100) say('idemand', 'People need work. Zone more industry.', 10);
    if (w.demand.r > 0.6 && s.jobs > 60) say('rdemand', 'Workers need homes. Zone more residential.', 10);
  }
}
