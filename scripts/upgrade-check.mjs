// Headless check of upgrades: roads, zones and services, their effects,
// undo and saving. Run with `npm run check:upgrades`.
import { World } from '../src/world.js';
import { Sim } from '../src/sim.js';
import { buildStarterTown } from '../src/starter.js';
import { N, T, Z, S, TER, ROAD_TIERS, SVC_TIERS } from '../src/config.js';

let failed = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) failed++; };
const commit = (w, sim, p, label = 'Upgrade') => { const r = w.commit(label, p, (ops) => w.doUpgrade(ops)); sim.refresh(); return r; };

const w = new World(4242);
w.generate();
const sim = new Sim(w);
buildStarterTown(w, sim);
for (let k = 0; k < 12 * 24; k++) sim.step();
w.funds = 100000;

// ---------- roads ----------
// a lone straight road on open land, to measure reach
let row = -1;
for (let z = 4; z < N - 12 && row < 0; z++) {
  let clear = true;
  for (let x = 4; x < 16 && clear; x++) for (let dz = 0; dz <= 7; dz++) {
    const i = w.idx(x, z + dz);
    if (w.type[i] !== T.EMPTY || w.terrain[i] === TER.WATER) { clear = false; break; }
  }
  if (clear) row = z;
}
ok(row >= 0, `found open land for a test road (row ${row})`);
const road = [];
for (let x = 4; x < 16; x++) road.push(w.idx(x, row));
w.commit('Road', w.planRoad(road), (ops) => w.doRoad(ops));
sim.refresh();
const mid = w.idx(10, row);
const reach = (d) => w.access[w.idx(10, row + d)];
ok(reach(3) && !reach(4), 'a street reaches 3 tiles');

const f0 = w.funds;
let p = w.planUpgrade([mid]);
ok(p.ops.length === 1 && p.cost === ROAD_TIERS[1].cost, `upgrading one tile to Avenue costs $${p.cost}`);
let r = commit(w, sim, p);
ok(r.ok && w.upg[mid] === 1 && w.funds === f0 - ROAD_TIERS[1].cost, 'the tile is an avenue and was paid for');
ok(reach(4) && !reach(5), 'an avenue reaches 4 tiles');

const st = w.planStreet(mid);
ok(st.ops.length === road.length && st.to === 2, `from the avenue tile, the whole street goes to Boulevard (${st.ops.length} tiles)`);
ok(w.planStreet(w.idx(5, row)).to === 1, 'from a street tile, the whole street goes to Avenue');
const expect = ROAD_TIERS[2].cost + (road.length - 1) * (ROAD_TIERS[1].cost + ROAD_TIERS[2].cost);
const before = w.funds;
p = w.planUpgrade([mid]);
commit(w, sim, p);
r = commit(w, sim, w.planStreet(mid), 'Upgrade street');
ok(r.ok && road.every((i) => w.upg[i] === 2), 'the whole street is a boulevard');
ok(Math.round(before - w.funds) === expect, `and cost $${expect} in all`);
ok(reach(5) && !reach(6), 'a boulevard reaches 5 tiles');
ok(w.planUpgrade([mid]).ops[0].why === 'Fully upgraded', 'a boulevard is as far as roads go');

// smog and value next to the boulevard vs. a plain street
sim.computeSmogAndValue();
const val = w.value[w.idx(10, row + 1)];
ok(val > 26, `land beside a boulevard gains value (${val.toFixed(1)})`);

// budget: road upkeep follows tiers
const b = sim.budget();
const roadLine = b.items.find((x) => x.label === 'Road upkeep');
ok(roadLine && roadLine.amount < 0, `road upkeep is in the budget (${roadLine && roadLine.amount})`);

// undo restores the tiers and the money
const fu = w.funds;
w.undo(); sim.refresh();
ok(road.filter((i) => i !== mid).every((i) => w.upg[i] === 0) && w.upg[mid] === 2, 'undo takes the street back to how it was');
ok(Math.round(w.funds - fu) === expect - ROAD_TIERS[2].cost, 'and gives the money back');

// ---------- zones ----------
let lot = -1;
for (let i = 0; i < N * N && lot < 0; i++) if (w.type[i] === T.ZONE && w.zone[i] === Z.R && w.level[i] === 1 && w.access[i] && w.powered[i]) lot = i;
ok(lot >= 0, 'found houses with power and a road');
p = w.planUpgrade([lot]);
r = commit(w, sim, p);
ok(r.ok && w.level[lot] === 2 && w.upg[lot] === 2, 'houses upgrade to apartments, paid up to level 2');
// a slump: demand collapses and land value is low, but the paid level stays
w.demand.r = -1;
const saved = sim.updateDemand;
sim.updateDemand = () => { w.demand.r = -1; };
for (let k = 0; k < 12 * 12; k++) sim.step();
sim.updateDemand = saved;
ok(w.level[lot] >= 2, `through a long slump the paid level is kept (level ${w.level[lot]})`);
// an empty lot without power cannot be built up
let dark = -1;
for (let i = 0; i < N * N && dark < 0; i++) if (w.type[i] === T.EMPTY && w.terrain[i] !== TER.WATER && !w.access[i]) dark = i;
w.commit('Zone', w.planZone([dark], Z.R), (ops) => w.doZone(ops, Z.R)); sim.refresh();
ok(w.planUpgrade([dark]).ops[0].why === 'Needs a road within reach first', 'a lot far from roads cannot be built up');

// ---------- services ----------
// a wind turbine and a coal plant on open land near the test road
const wx = 12, wz = row + 2;
w.commit('Wind', w.planService(wx, wz, S.WIND), () => w.doService(wx, wz, S.WIND));
const cx = 5, cz = row + 2;
w.commit('Coal', w.planService(cx, cz, S.COAL), () => w.doService(cx, cz, S.COAL));
sim.refresh();
const cap0 = w.stats.powerCap;
const coal = w.idx(cx, cz);
r = commit(w, sim, w.planUpgrade([w.idx(cx + 1, cz + 1)])); // tap any tile of the plant
ok(r.ok && w.upg[coal] === 1, 'tapping any tile of a coal plant upgrades the plant');
ok(w.stats.powerCap - cap0 === SVC_TIERS[S.COAL][1].power - SVC_TIERS[S.COAL][0].power, `+${w.stats.powerCap - cap0} MW`);
const both = w.planUpgrade([coal, w.idx(cx + 1, cz), w.idx(wx, wz)]);
ok(both.ops.length === 2, 'a drag over a plant and a turbine upgrades each once');
commit(w, sim, both);
ok(w.upg[coal] === 2 && w.upg[w.idx(wx, wz)] === 1, 'coal plant at tier 2, turbine at tier 1');
const svcBudget = sim.budget().items.find((x) => x.label === 'Coal power plant');
ok(svcBudget && svcBudget.amount <= -SVC_TIERS[S.COAL][2].upkeep, `coal upkeep follows the tier (${svcBudget && svcBudget.amount})`);
// bulldozing a plant and building again starts from scratch
w.commit('Bulldoze', w.planBulldoze([coal]), (ops) => w.doBulldoze(ops));
w.commit('Coal', w.planService(cx, cz, S.COAL), () => w.doService(cx, cz, S.COAL));
ok(w.upg[coal] === 0, 'a new plant on the same spot starts unupgraded');
w.undo(); w.undo();
ok(w.upg[coal] === 2, 'undoing both brings the upgraded plant back');

// ---------- saving ----------
const json = w.serialize();
const w2 = World.deserialize(json);
let same = true;
for (let i = 0; i < N * N; i++) if (w2.upg[i] !== w.upg[i]) { same = false; break; }
ok(same, 'upgrades survive a save and load');
const old = JSON.parse(json);
delete old.upg;
const w3 = World.deserialize(JSON.stringify(old));
ok(w3.upg.every((v) => v === 0), 'a save from before upgrades loads with nothing upgraded');

console.log(failed ? `${failed} check(s) failed` : 'all upgrade checks passed');
process.exit(failed ? 1 : 0);
