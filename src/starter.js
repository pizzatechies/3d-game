// Lays out a small starter town in the middle of the map and lets it grow
// for a while, so a new game opens on a living place instead of bare grass.
import { N, Z, S } from './config.js';

export function buildStarterTown(world, sim, months = 16) {
  const c = N >> 1;
  const line = (x0, z0, x1, z1) => {
    const out = [];
    const dx = Math.sign(x1 - x0), dz = Math.sign(z1 - z0);
    let x = x0, z = z0;
    for (;;) {
      if (world.inb(x, z)) out.push(world.idx(x, z));
      if (x === x1 && z === z1) break;
      x += dx; z += dz;
    }
    return out;
  };
  const rect = (x0, z0, x1, z1) => {
    const out = [];
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (world.inb(x, z)) out.push(world.idx(x, z));
    return out;
  };
  const road = (...a) => { const p = world.planRoad(line(...a)); world.commit('road', p, (ops) => world.doRoad(ops), { free: true }); };
  const zone = (z, ...a) => { const p = world.planZone(rect(...a), z); world.commit('zone', p, (ops) => world.doZone(ops, z), { free: true }); };
  const svc = (s, x, z) => { const p = world.planService(x, z, s); if (p.ok) world.commit('svc', p, () => world.doService(x, z, s), { free: true }); };

  // streets
  road(c - 14, c, c + 15, c);
  road(c - 8, c - 4, c + 8, c - 4);
  road(c - 8, c + 4, c + 8, c + 4);
  road(c - 8, c - 4, c - 8, c + 4);
  road(c, c - 8, c, c + 8);
  road(c + 8, c - 4, c + 8, c + 4);

  // neighbourhoods
  zone(Z.R, c - 7, c - 3, c - 1, c - 1);
  zone(Z.R, c + 1, c - 3, c + 7, c - 1);
  zone(Z.R, c - 7, c - 7, c - 1, c - 5);
  zone(Z.R, c + 1, c - 7, c + 6, c - 5);
  zone(Z.C, c - 7, c + 1, c - 1, c + 1);
  zone(Z.C, c + 1, c + 1, c + 7, c + 1);
  zone(Z.R, c - 7, c + 2, c - 1, c + 3);
  zone(Z.R, c + 1, c + 2, c + 7, c + 3);
  zone(Z.R, c - 6, c + 5, c - 1, c + 7);
  zone(Z.I, c + 10, c - 3, c + 14, c - 1);
  zone(Z.I, c + 10, c + 1, c + 14, c + 3);
  svc(S.PARK, c - 4, c + 2);
  svc(S.PARK, c + 4, c - 2);
  svc(S.PARK, c + 2, c + 6);

  // clean power to the west
  svc(S.WIND, c - 11, c - 1);
  svc(S.WIND, c - 11, c + 1);
  svc(S.WIND, c - 12, c - 1);
  svc(S.WIND, c - 12, c + 1);
  svc(S.WIND, c - 13, c - 1);
  svc(S.WIND, c - 13, c + 1);
  svc(S.WIND, c - 14, c - 1);
  svc(S.WIND, c - 14, c + 1);

  world.undoStack.length = 0;
  sim.refresh();
  for (let k = 0; k < months * 12; k++) sim.step();
  world.history.length = 0;
  world.funds = 25000;
  world.undoStack.length = 0;
}
