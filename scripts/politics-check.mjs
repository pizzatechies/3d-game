// Headless check of elections and the solo region: grows the starter town
// for a number of years with the computer towns and prints what happened.
// Run with `node scripts/politics-check.mjs [seed] [years]`.
import { World } from '../src/world.js';
import { Sim } from '../src/sim.js';
import { buildStarterTown } from '../src/starter.js';
import { Politics } from '../src/politics.js';
import { Region } from '../src/region/region.js';

const seed = Number(process.argv[2] ?? 12345);
const years = Number(process.argv[3] ?? 12);
const w = new World(seed);
w.generate();
buildStarterTown(w, new Sim(w));
w.mayor = 'Test Mayor';
const sim = new Sim(w);
const region = new Region({ world: w, toast: (t) => console.log(`  toast: ${t}`) });
const pol = new Politics(w, region);
region.politics = pol;
w.listeners.add((type, d) => {
  if (type === 'month') { region.monthly(); pol.monthly(); }
  if (type === 'politics' && d.type === 'election') {
    console.log(`Y${d.year} ${d.kind} ${d.office}: ${d.won ? 'WON' : 'lost'} ${d.share}% vs ${d.rival.name}${d.ousted ? ' (ousted, stays on)' : ''}`);
    if (d.ousted) pol.stayOn();
  }
});
// a friendly neighbour, a power deal and a policy along the way
let linked = false;
for (let m = 0; m < years * 12; m++) {
  for (let t = 0; t < 12; t++) sim.step();
  if (!linked && w.funds > 5000) {
    const id = region.neighbours()[0].id;
    console.log(`  link: ${region.connectHighway(id).msg}`);
    console.log(`  gift: ${region.gift(id, 2000).msg}`);
    linked = true;
  }
  if (w.funds > 20000 && w.tax > 7) w.tax = 7; // a popular tax cut once the city is rich
  const c = pol.canRun();
  if (c.ok && c.thisYear && !w.politics.running) { pol.run(); console.log(`Y${w.year} M${w.month + 1}: running for ${c.office}`); }
  if (w.politics.office !== 'mayor' && !w.politics.policy) pol.setPolicy('green');
  if (w.month === 0) {
    const s = w.stats;
    console.log(`Y${w.year} pop=${s.pop} funds=${Math.round(w.funds)} net=${w.lastBudget.net} approval=${Math.round(w.politics.approval)} office=${w.politics.office} drivers=${w.politics.drivers.map((d) => `${d.key}:${d.v}`).join(',')} commute=${w.ext.commuteJobs}/${w.ext.commuteWorkers} items=${w.lastBudget.items.filter((i) => !['Taxes', 'Road upkeep'].includes(i.label)).map((i) => `${i.label}:${i.amount}`).join(',')}`);
  }
}
console.log('AI towns:', region.neighbours().map((c) => `${c.name} ${c.pop} ${c.office} power=${c.power} friend=${c.friend?.toFixed(1)}`).join(' | '));
console.log('Career:', w.politics.career.map((e) => `Y${e.year} ${e.text}`).join(' / '));
console.log('News:', w.region.news.slice(-6).map((n) => n.text).join(' / '));
const s2 = World.deserialize(w.serialize());
console.log('save round-trip:', s2.mayor, s2.politics.office, s2.region.ai.length, s2.region.links.length, s2.hour);
