// Turns pointer gestures into build plans, previews and edits.
import { N, T, Z, S, TER, SERVICES, SVC_TIERS, ROAD_TIERS, MAX_TIER, ZONE_STATS, ZONE_NAME, TOOLS } from './config.js';

const LEVEL_NAME = {
  [Z.R]: ['Empty lot', 'Houses', 'Apartments', 'Residential tower'],
  [Z.C]: ['Empty lot', 'Shops', 'Offices', 'Skyscraper'],
  [Z.I]: ['Empty lot', 'Workshop', 'Factory', 'Heavy industry'],
};
const money = (v) => (Number.isInteger(v) ? `$${v.toLocaleString()}` : `$${v.toFixed(2)}`);
const roadName = (tier, bridge) => (tier ? ROAD_TIERS[tier].name + (bridge ? ' bridge' : '') : bridge ? 'Bridge' : 'Road');

export class ToolController {
  constructor({ world, view, ui, sound }) {
    this.world = world;
    this.view = view;
    this.ui = ui;
    this.sound = sound;
    this.tool = TOOLS[0];
    this.drag = null;
    this.hoverTile = null;
    this.inspected = -1;
  }

  setWorld(w) { this.world = w; this.cancel(); this.inspected = -1; }

  setTool(id) {
    this.tool = TOOLS.find((t) => t.id === id) || TOOLS[0];
    this.cancel();
    this.refreshHover();
  }

  cancel() {
    this.drag = null;
    this.view.showPreview(null);
    this.ui.tip(null);
  }

  tileRoute(x0, z0, x1, z1) {
    const out = [];
    const w = this.world;
    const horizFirst = Math.abs(x1 - x0) >= Math.abs(z1 - z0);
    const sx = Math.sign(x1 - x0), sz = Math.sign(z1 - z0);
    let x = x0, z = z0;
    out.push(w.idx(x, z));
    if (horizFirst) {
      while (x !== x1) { x += sx; out.push(w.idx(x, z)); }
      while (z !== z1) { z += sz; out.push(w.idx(x, z)); }
    } else {
      while (z !== z1) { z += sz; out.push(w.idx(x, z)); }
      while (x !== x1) { x += sx; out.push(w.idx(x, z)); }
    }
    return out;
  }

  tileRect(x0, z0, x1, z1) {
    const out = [];
    for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) {
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) out.push(this.world.idx(x, z));
    }
    return out;
  }

  plan(x0, z0, x1, z1) {
    const w = this.world, t = this.tool;
    if (t.id === 'road') return w.planRoad(this.tileRoute(x0, z0, x1, z1));
    if (t.zone) return w.planZone(this.tileRect(x0, z0, x1, z1), t.zone);
    if (t.id === 'bulldoze') return w.planBulldoze(this.tileRect(x0, z0, x1, z1));
    if (t.id === 'upgrade') return w.planUpgrade(this.tileRect(x0, z0, x1, z1));
    if (t.svc) {
      const s = SERVICES[t.svc].size;
      const ox = Math.min(Math.max(0, x1 - ((s - 1) >> 1)), N - s);
      const oz = Math.min(Math.max(0, z1 - ((s - 1) >> 1)), N - s);
      const p = w.planService(ox, oz, t.svc);
      p.x = ox; p.z = oz;
      return p;
    }
    return null;
  }

  // ----- pointer hooks (tile coords, client coords) -----
  hover(tile, cx, cy) {
    this.hoverTile = tile;
    this.lastClient = [cx, cy];
    if (this.drag) return this.dragMove(tile, cx, cy);
    this.refreshHover();
  }

  refreshHover() {
    const tile = this.hoverTile;
    const t = this.tool;
    if (!tile) {
      this.view.showCursor(-1); this.view.showGhost(null); this.view.showPreview(null); this.ui.tip(null);
      return;
    }
    const [x, z] = tile;
    if (t.svc) {
      const p = this.plan(x, z, x, z);
      const size = SERVICES[t.svc].size;
      this.view.showCursor(p.x, p.z, size, p.ok ? '#ffffff' : '#ff4b3a');
      this.view.showGhost(t.svc, p.x, p.z, p.ok);
      this.view.showPreview(p.ops);
      this.showCost(p, p.ok ? null : 'Blocked');
      return;
    }
    this.view.showGhost(null);
    this.view.showPreview(null);
    if (t.id === 'upgrade') { this.hoverUpgrade(x, z); return; }
    this.view.showCursor(x, z, 1, t.id === 'bulldoze' ? '#ff8a5c' : '#ffffff');
    this.ui.tip(null);
  }

  // The Upgrade tool outlines the thing under the pointer and says what the
  // next step is and what it costs.
  hoverUpgrade(x, z) {
    const u = this.world.upgradeInfo(this.world.idx(x, z));
    if (!u) { this.view.showCursor(x, z, 1, '#ffffff'); this.ui.tip(null); return; }
    const size = u.kind === 'svc' ? SERVICES[u.svc].size : 1;
    this.view.showCursor(u.i % N, (u.i / N) | 0, size, u.why ? '#ff8a5c' : '#7be495');
    if (!this.lastClient) return;
    const afford = u.cost <= this.world.funds;
    const text = u.why || `${this.upName(u)} · ${money(u.cost)}${afford ? '' : ' · not enough money'}`;
    this.ui.tip(text, this.lastClient[0], this.lastClient[1], !u.why && afford);
  }

  // what an upgrade turns a thing into
  upName(u) {
    const w = this.world;
    if (u.kind === 'zone') return LEVEL_NAME[w.zone[u.i]][u.to];
    if (u.kind === 'road') return ROAD_TIERS[u.to].name;
    return SVC_TIERS[u.svc][u.to].title;
  }

  // a service's preview covers its whole footprint
  previewOps(ops) {
    if (this.tool.id !== 'upgrade') return ops;
    const w = this.world, out = [];
    for (const o of ops) {
      if (w.type[o.i] === T.SVC) for (const j of w.footprint(o.i)) out.push({ i: j, ok: o.ok });
      else out.push(o);
    }
    return out;
  }

  showCost(p, note) {
    if (!this.lastClient) return;
    const afford = p.cost <= this.world.funds;
    let text = note || (p.cost ? `$${Math.round(p.cost).toLocaleString()}` : '');
    if (!note && p.cost && !afford) text += ' · not enough money';
    this.ui.tip(text || null, this.lastClient[0], this.lastClient[1], !note && afford);
  }

  dragStart(tile, cx, cy) {
    if (!tile) return;
    this.lastClient = [cx, cy];
    const t = this.tool;
    if (t.id === 'inspect') { this.inspect(tile); return; }
    this.drag = { x0: tile[0], z0: tile[1], x1: tile[0], z1: tile[1] };
    this.updateDrag();
  }

  dragMove(tile, cx, cy) {
    if (!this.drag || !tile) return;
    this.lastClient = [cx, cy];
    this.drag.x1 = tile[0]; this.drag.z1 = tile[1];
    this.updateDrag();
  }

  updateDrag() {
    const d = this.drag;
    if (this.tool.svc) { this.hoverTile = [d.x1, d.z1]; this.refreshHover(); return; }
    const p = this.plan(d.x0, d.z0, d.x1, d.z1);
    this.view.showPreview(this.previewOps(p.ops));
    this.view.showCursor(d.x1, d.z1, 1);
    const n = p.ops.filter((o) => o.ok).length;
    const why = this.tool.id === 'upgrade' && p.ops.length === 1 ? p.ops[0].why : null;
    this.showCost(p, n ? null : why || 'Nothing to do here');
  }

  dragEnd() {
    if (!this.drag) return;
    const d = this.drag;
    const p = this.tool.svc ? this.plan(d.x1, d.z1, d.x1, d.z1) : this.plan(d.x0, d.z0, d.x1, d.z1);
    this.drag = null;
    this.view.showPreview(null);
    this.ui.tip(null);
    this.commitPlan(p);
    this.refreshHover();
  }

  commitPlan(p) {
    if (!p) return;
    const w = this.world, t = this.tool;
    let res;
    if (t.id === 'road') res = w.commit('Road', p, (ops) => w.doRoad(ops));
    else if (t.zone) res = w.commit(ZONE_NAME[t.zone] + ' zone', p, (ops) => w.doZone(ops, t.zone));
    else if (t.id === 'bulldoze') res = w.commit('Bulldoze', p, (ops) => w.doBulldoze(ops));
    else if (t.id === 'upgrade') { this.commitUpgrade(p, 'Upgrade'); return; }
    else if (t.svc) {
      if (!p.ok) { this.sound.play('error'); this.ui.toast('That spot is blocked. Services need clear, dry land.', 'warn'); return; }
      res = w.commit(SERVICES[t.svc].name, p, () => w.doService(p.x, p.z, t.svc));
    }
    if (!res) return;
    if (res.ok) {
      this.sound.play(t.id === 'bulldoze' ? 'bulldoze' : 'build');
      this.ui.moneyFloat(-res.cost);
    } else if (res.reason === 'funds') {
      this.sound.play('error');
      this.ui.toast(`Not enough money: that costs $${Math.round(p.cost).toLocaleString()}.`, 'warn');
    }
  }

  // Apply an upgrade plan, with sound, the money float and a note of what
  // changed (or why nothing did).
  commitUpgrade(p, label) {
    const w = this.world;
    const done = p.ops.filter((o) => o.ok);
    const one = done.length === 1 ? done[0] : null;
    const what = one ? this.upName({ ...w.upgradeInfo(one.i), to: one.to }) : null;
    const res = w.commit(label, p, (ops) => w.doUpgrade(ops));
    if (res.ok) {
      this.sound.play('upgrade');
      this.ui.moneyFloat(-res.cost);
      const text = p.to ? `The whole street is now ${ROAD_TIERS[p.to].name === 'Avenue' ? 'an' : 'a'} ${ROAD_TIERS[p.to].name.toLowerCase()}.`
        : one ? `Upgraded: ${what}.` : `Upgraded ${this.count(done)}.`;
      this.ui.toast(text, 'good', 2600, 'upgrade');
    } else {
      this.sound.play('error');
      const why = p.ops.find((o) => o.why)?.why;
      if (res.reason === 'funds') this.ui.toast(`Not enough money: that costs ${money(p.cost)}.`, 'warn');
      else this.ui.toast(why ? `${why}.` : 'Nothing here to upgrade.', 'warn', 2600, 'upgrade');
    }
    return res;
  }

  // "3 road tiles and 2 buildings"
  count(ops) {
    const roads = ops.filter((o) => o.kind === 'road').length, other = ops.length - roads;
    const part = (n, one, many) => (n ? `${n} ${n === 1 ? one : many}` : '');
    return [part(roads, 'road tile', 'road tiles'), part(other, 'building', 'buildings')].filter(Boolean).join(' and ');
  }

  // the Upgrade button in the Inspect panel; street = the whole straight road
  upgradeHere(street = false) {
    const w = this.world, i = this.inspected;
    if (i < 0) return;
    this.commitUpgrade(street ? w.planStreet(i) : w.planUpgrade([i]), street ? 'Upgrade street' : 'Upgrade');
    this.refreshInspect();
  }

  inspect(tile) {
    const [x, z] = tile;
    const w = this.world;
    this.inspected = w.idx(x, z);
    this.ui.showInspect(this.describe(this.inspected));
    const i = this.inspected;
    if (w.type[i] === T.SVC) {
      const a = w.anchor[i];
      this.view.showCursor(a % N, (a / N) | 0, SERVICES[w.svc[a]].size, '#ffd166');
    } else this.view.showCursor(x, z, 1, '#ffd166');
  }

  describe(i) {
    const w = this.world;
    const x = i % N, z = (i / N) | 0;
    const rows = [];
    let title = 'Open land', sub = '';
    const t = w.type[i];
    if (t === T.ROAD) {
      const bridge = w.terrain[i] === TER.WATER, rt = ROAD_TIERS[Math.min(MAX_TIER, w.upg[i])];
      title = roadName(Math.min(MAX_TIER, w.upg[i]), bridge);
      sub = 'Carries traffic and power';
      rows.push(['Road access', `Zones within ${rt.reach} tiles`]);
      rows.push(['Upkeep', `${money(bridge ? rt.bridgeUpkeep : rt.upkeep)} a month`]);
    } else if (t === T.ZONE) {
      const L = w.level[i], zn = w.zone[i];
      title = LEVEL_NAME[zn][L];
      sub = ZONE_NAME[zn] + ' zone' + (L ? ` · level ${L}` : '');
      const st = ZONE_STATS[zn];
      if (zn === Z.R) rows.push(['Residents', st.pop[L]]); else rows.push(['Jobs', st.jobs[L]]);
      rows.push(['Power', w.powered[i] ? 'Connected' : 'No power', !w.powered[i]]);
      rows.push(['Road access', w.access[i] ? 'Yes' : 'Too far from a road', !w.access[i]]);
      if (!L) {
        const why = !w.access[i] ? 'Needs a road within reach.' : !w.powered[i] ? 'Needs power: connect it to a power plant.' :
          'Waiting for demand to build here.';
        rows.push(['Status', why]);
      }
      if (w.upg[i] && L) rows.push(['Paid for', `Keeps level ${Math.min(L, w.upg[i])} through slumps`]);
    } else if (t === T.SVC) {
      const a = w.anchor[i];
      const tier = Math.min(MAX_TIER, w.upg[a]);
      const def = SVC_TIERS[w.svc[a]][tier];
      title = def.name;
      sub = `${tier ? `${def.title} · ` : ''}Upkeep $${def.upkeep} a month`;
      if (def.power) {
        rows.push(['Output', `${def.power} MW`]);
        rows.push(['Grid', `${w.stats.powerUse} of ${w.stats.powerCap} MW in use`, w.stats.powerUse > w.stats.powerCap]);
      }
      if (def.radius) rows.push(['Effect', `Raises land value within ${def.radius} tiles${w.svc[a] === S.CAPITOL ? ' and lifts approval' : ''}`]);
    } else if (w.terrain[i] === TER.WATER) {
      title = 'Water'; sub = 'Roads can cross as bridges';
    } else if (w.tree[i]) {
      title = 'Woodland'; sub = 'Trees raise nearby land value';
    }
    if (w.terrain[i] !== TER.WATER) {
      rows.push(['Land value', Math.round(w.value[i])]);
      rows.push(['Pollution', Math.round(w.smog[i]), w.smog[i] > 40]);
    }
    return { title, sub, rows, x, z, up: this.offer(i) };
  }

  // The upgrade part of the Inspect panel: where the thing stands, the next
  // step with what it changes and costs, and for a road the whole street.
  offer(i) {
    const w = this.world;
    const u = w.upgradeInfo(i);
    if (!u) return null;
    const o = { tier: u.tier, max: u.max, cost: u.cost, why: u.why, next: u.to ? this.upName(u) : null, gains: [], afford: u.cost <= w.funds };
    const gain = (label, a, b, fmt = (v) => v) => { if (a !== b) o.gains.push([label, fmt(a), fmt(b)]); };
    if (u.kind === 'road') {
      o.levels = ROAD_TIERS.map((r) => r.name);
      if (u.to) {
        const a = ROAD_TIERS[u.tier], b = ROAD_TIERS[u.to];
        o.blurb = b.blurb;
        gain('Road access', a.reach, b.reach, (v) => `${v} tiles`);
        gain('Land value nearby', a.value, b.value, (v) => `+${v}`);
        gain('Traffic fumes', a.fumes, b.fumes, (v) => `${Math.round(v * 100)}%`);
        gain('Upkeep', u.bridge ? a.bridgeUpkeep : a.upkeep, u.bridge ? b.bridgeUpkeep : b.upkeep, (v) => `${money(v)}/mo`);
        const st = w.planStreet(i);
        if (st.ops.length > 1) o.street = { n: st.ops.length, cost: st.cost, afford: st.cost <= w.funds };
      }
    } else if (u.kind === 'zone') {
      const zn = w.zone[i], st = ZONE_STATS[zn];
      o.levels = LEVEL_NAME[zn];
      if (u.to) {
        o.blurb = u.tier ? 'Build it up now, without waiting for demand. A level the city pays for is kept through slumps.'
          : 'Build here now, without waiting for demand.';
        if (zn === Z.R) gain('Residents', st.pop[u.tier], st.pop[u.to]); else gain('Jobs', st.jobs[u.tier], st.jobs[u.to]);
        gain('Power use', st.power[u.tier], st.power[u.to], (v) => `${v} MW`);
        gain('Pollution', st.smog[u.tier], st.smog[u.to]);
      }
    } else {
      o.levels = SVC_TIERS[u.svc].map((d, k) => (k ? d.title : 'As built'));
      if (u.to) {
        const a = SVC_TIERS[u.svc][u.tier], b = SVC_TIERS[u.svc][u.to];
        o.blurb = b.blurb;
        gain('Output', a.power, b.power, (v) => `${v} MW`);
        gain('Pollution', a.smog, b.smog);
        gain('Reach', a.radius, b.radius, (v) => `${v} tiles`);
        gain('Land value boost', a.bonus, b.bonus, (v) => `+${v}`);
        gain('Approval', a.approval, b.approval, (v) => `+${v}`);
        gain('Upkeep', a.upkeep, b.upkeep, (v) => `$${v}/mo`);
      }
    }
    return o;
  }

  refreshInspect() {
    if (this.inspected >= 0 && this.ui.inspectOpen()) this.ui.showInspect(this.describe(this.inspected));
  }
}
