// Headless balance check: builds the starter town, runs the simulation for
// a few years and prints the numbers. Run with `npm run check`.
import { World } from '../src/world.js';
import { Sim } from '../src/sim.js';
import { buildStarterTown } from '../src/starter.js';
import { N, T, Z } from '../src/config.js';

const seed = Number(process.argv[2] ?? 12345);
const w = new World(seed);
w.generate();
const sim = new Sim(w);
const t0 = performance.now();
buildStarterTown(w, sim);
const t1 = performance.now();
const levels = () => {
  const c = { R: [0, 0, 0, 0], C: [0, 0, 0, 0], I: [0, 0, 0, 0] };
  for (let i = 0; i < N * N; i++) if (w.type[i] === T.ZONE) c['xRCI'[w.zone[i]]][w.level[i]]++;
  return JSON.stringify(c);
};
const line = () => {
  const s = w.stats, d = w.demand;
  console.log(`Y${w.year} M${w.month + 1} pop=${s.pop} jobs=${s.jobsC}/${s.jobsI} funds=${Math.round(w.funds)} net=${w.lastBudget.net} power=${s.powerUse}/${s.powerCap} demand r=${d.r.toFixed(2)} c=${d.c.toFixed(2)} i=${d.i.toFixed(2)} ${levels()}`);
};
console.log(`starter town built in ${(t1 - t0).toFixed(0)} ms`);
line();
for (let y = 0; y < 4; y++) {
  for (let m = 0; m < 12 * 12; m++) sim.step();
  line();
}
const t2 = performance.now();
console.log(`avg step ${((t2 - t1) / (4 * 144)).toFixed(2)} ms`);
