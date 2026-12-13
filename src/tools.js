// Turns pointer gestures into build plans, previews and edits.
import { N, T, Z, S, TER, SERVICES, ZONE_STATS, ZONE_NAME, TOOLS } from './config.js';

const LEVEL_NAME = {
  [Z.R]: ['Empty lot', 'Houses', 'Apartments', 'Residential tower'],
  [Z.C]: ['Empty lot', 'Shops', 'Offices', 'Skyscraper'],
  [Z.I]: ['Empty lot', 'Workshop', 'Factory', 'Heavy industry'],
};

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
    this.view.showCursor(x, z, 1, t.id === 'bulldoze' ? '#ff8a5c' : '#ffffff');
    this.view.showPreview(null);
    this.ui.tip(null);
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
    this.view.showPreview(p.ops);
    this.view.showCursor(d.x1, d.z1, 1);
    const n = p.ops.filter((o) => o.ok).length;
    this.showCost(p, n ? null : 'Nothing to do here');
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

  inspect(tile) {
    const [x, z] = tile;
    this.inspected = this.world.idx(x, z);
    this.ui.showInspect(this.describe(this.inspected));
    this.view.showCursor(x, z, 1, '#ffd166');
  }

  describe(i) {
    const w = this.world;
    const x = i % N, z = (i / N) | 0;
    const rows = [];
    let title = 'Open land', sub = '';
    const t = w.type[i];
    if (t === T.ROAD) {
      title = w.terrain[i] === TER.WATER ? 'Bridge' : 'Road';
      sub = 'Carries traffic and power';
    } else if (t === T.ZONE) {
      const L = w.level[i], zn = w.zone[i];
      title = LEVEL_NAME[zn][L];
      sub = ZONE_NAME[zn] + ' zone' + (L ? ` · level ${L}` : '');
      const st = ZONE_STATS[zn];
      if (zn === Z.R) rows.push(['Residents', st.pop[L]]); else rows.push(['Jobs', st.jobs[L]]);
      rows.push(['Power', w.powered[i] ? 'Connected' : 'No power', !w.powered[i]]);
      rows.push(['Road access', w.access[i] ? 'Yes' : 'Too far from a road', !w.access[i]]);
      if (!L) {
        const why = !w.access[i] ? 'Needs a road within 3 tiles.' : !w.powered[i] ? 'Needs power: connect it to a power plant.' :
          'Waiting for demand to build here.';
        rows.push(['Status', why]);
      }
    } else if (t === T.SVC) {
      const a = w.anchor[i];
      const def = SERVICES[w.svc[a]];
      title = def.name;
      sub = `Upkeep $${def.upkeep} a month`;
      if (def.power) {
        rows.push(['Output', `${def.power} MW`]);
        rows.push(['Grid', `${w.stats.powerUse} of ${w.stats.powerCap} MW in use`, w.stats.powerUse > w.stats.powerCap]);
      }
      if (w.svc[a] === S.PARK) rows.push(['Effect', 'Raises land value within 5 tiles']);
      if (w.svc[a] === S.SCHOOL) rows.push(['Effect', 'Raises land value within 9 tiles']);
      if (w.svc[a] === S.CAPITOL) rows.push(['Effect', 'Raises land value within 12 tiles and lifts approval']);
    } else if (w.terrain[i] === TER.WATER) {
      title = 'Water'; sub = 'Roads can cross as bridges';
    } else if (w.tree[i]) {
      title = 'Woodland'; sub = 'Trees raise nearby land value';
    }
    if (w.terrain[i] !== TER.WATER) {
      rows.push(['Land value', Math.round(w.value[i])]);
      rows.push(['Pollution', Math.round(w.smog[i]), w.smog[i] > 40]);
    }
    return { title, sub, rows, x, z };
  }

  refreshInspect() {
    if (this.inspected >= 0 && this.ui.inspectOpen()) this.ui.showInspect(this.describe(this.inspected));
  }
}
