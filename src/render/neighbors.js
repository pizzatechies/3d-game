// Neighbouring cities in the region, drawn as small diorama islands around
// the map, with a highway bridge to each one you are linked with and a
// floating name label.
import * as THREE from 'three';
import { N } from '../config.js';
import { Pool } from './pool.js';
import { kitGeo } from './models.js';

const SIZE = 19; // island width in tiles
const GAP = 7; // open air between the map edge and an island
const EDGE = N / 2;
const CENTER = EDGE + GAP + SIZE / 2;
// side: 0 = east (+x), 1 = north (-z), 2 = west (-x), 3 = south (+z); off = shift along the edge
const SLOTS = [
  { side: 0, off: 0 }, { side: 1, off: 0 }, { side: 2, off: 0 },
  { side: 3, off: 0 }, { side: 0, off: -24 }, { side: 2, off: 24 },
];
const TINTS = ['#f4efe6', '#e8eef6', '#f2e4d8', '#e2ecf0', '#efe8f4', '#f6f0dc'].map((c) => new THREE.Color(c));

const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const p = new THREE.Vector3();
const s = new THREE.Vector3();
const Y = new THREE.Vector3(0, 1, 0);
const proj = new THREE.Vector3();
const tint = new THREE.Color();

function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}

function slotPos(slot) {
  const { side, off } = SLOTS[slot];
  if (side === 0) return [CENTER, off];
  if (side === 2) return [-CENTER, off];
  if (side === 1) return [off, -CENTER];
  return [off, CENTER];
}

export class Neighbors {
  constructor(root, blockGeo, mat) {
    this.group = new THREE.Group();
    root.add(this.group);
    this.islandGeo = kitGeo((k) => {
      k.box(SIZE, 1.5, SIZE, 0, -1.6, 0, '#7b5b40');
      k.box(SIZE, 0.1, SIZE, 0, -0.1, 0, '#86c463');
      for (let a = -2; a <= 2; a++) {
        const o = a * 4.5;
        k.box(SIZE - 1, 0.02, 0.8, 0, 0, o, '#4d525b');
        k.box(0.8, 0.02, SIZE - 1, o, 0, 0, '#4d525b');
      }
    });
    // a unit-long highway bridge along +x
    this.roadGeo = kitGeo((k) => {
      k.box(1, 0.14, 1.3, 0, -0.16, 0, '#a19c93');
      k.box(1, 0.03, 1.1, 0, -0.02, 0, '#4d525b');
      k.box(1, 0.01, 0.06, 0, 0.012, 0, '#f2c94c');
      k.box(1, 0.08, 0.05, 0, 0.0, 0.6, '#ece8df');
      k.box(1, 0.08, 0.05, 0, 0.0, -0.6, '#ece8df');
    });
    this.islands = SLOTS.map(() => {
      const m = new THREE.Mesh(this.islandGeo, mat);
      m.receiveShadow = true;
      m.visible = false;
      this.group.add(m);
      return m;
    });
    this.roads = SLOTS.map(() => {
      const m = new THREE.Mesh(this.roadGeo, mat);
      m.castShadow = true; m.receiveShadow = true;
      m.visible = false;
      this.group.add(m);
      return m;
    });
    this.blocks = new Pool(blockGeo, mat, 256, { colors: true });
    this.group.add(this.blocks.mesh);
    this.slotOf = new Map(); // city id -> slot
    this.cities = [];
    this.layer = document.createElement('div');
    this.layer.id = 'labels';
    document.body.appendChild(this.layer);
    this.labels = SLOTS.map((_, k) => {
      const el = document.createElement('button');
      el.className = 'nlabel';
      el.hidden = true;
      el.innerHTML = '<i></i><b></b><small></small>';
      el.addEventListener('click', () => { const c = this.cities.find((x) => this.slotOf.get(x.id) === k); if (c) this.onPick?.(c); });
      this.layer.appendChild(el);
      return el;
    });
    this.onPick = null;
    this.visible = true;
  }

  // list: [{ id, name, mayor, office, pop, linked, online, ai }]
  setCities(list) {
    this.cities = list.slice(0, SLOTS.length);
    const ids = new Set(this.cities.map((c) => c.id));
    for (const [id] of this.slotOf) if (!ids.has(id)) this.slotOf.delete(id);
    const used = new Set(this.slotOf.values());
    for (const c of this.cities) {
      if (this.slotOf.has(c.id)) continue;
      let k = 0;
      while (used.has(k)) k++;
      this.slotOf.set(c.id, k); used.add(k);
    }
    this.blocks.clear();
    this.islands.forEach((m) => { m.visible = false; });
    this.roads.forEach((m) => { m.visible = false; });
    this.labels.forEach((l) => { l.hidden = true; });
    for (const c of this.cities) this.drawCity(c, this.slotOf.get(c.id));
  }

  drawCity(c, slot) {
    const [cx, cz] = slotPos(slot);
    const isl = this.islands[slot];
    isl.position.set(cx, 0, cz);
    isl.visible = true;
    // skyline: denser and taller with population
    const rnd = hashStr(String(c.id));
    const pop = Math.max(0, c.pop || 0);
    const count = Math.max(4, Math.min(64, Math.round(Math.sqrt(pop) / 1.9)));
    const tall = Math.min(1, pop / 30000);
    const cells = [];
    for (let bx = 0; bx < 4; bx++) for (let bz = 0; bz < 4; bz++) for (let u = 0; u < 2; u++) for (let v = 0; v < 2; v++) {
      const x = -6.75 + bx * 4.5 + (u - 0.5) * 1.8;
      const z = -6.75 + bz * 4.5 + (v - 0.5) * 1.8;
      cells.push({ x, z, d: Math.hypot(x, z) + rnd() * 3 });
    }
    cells.sort((a, b) => a.d - b.d);
    for (let k = 0; k < count && k < cells.length; k++) {
      const cell = cells[k];
      const centre = 1 - Math.min(1, cell.d / 14);
      const h = 0.35 + rnd() * 0.5 + centre * (0.4 + tall * 4.2) * (0.5 + rnd());
      const w = 1.25 + rnd() * 0.35;
      q.setFromAxisAngle(Y, 0);
      m4.compose(p.set(cx + cell.x, 0, cz + cell.z), q, s.set(w, h, w));
      tint.copy(TINTS[Math.floor(rnd() * TINTS.length)]);
      this.blocks.set(slot * 100 + k, m4, tint);
    }
    // highway bridge
    const road = this.roads[slot];
    if (c.linked) {
      const { side, off } = SLOTS[slot];
      const mid = EDGE + GAP / 2;
      const len = GAP + 1.2;
      if (side === 0 || side === 2) {
        road.position.set(side === 0 ? mid : -mid, 0, off);
        road.rotation.y = 0;
      } else {
        road.position.set(off, 0, side === 3 ? mid : -mid);
        road.rotation.y = Math.PI / 2;
      }
      road.scale.set(len, 1, 1);
      road.visible = true;
    }
    const el = this.labels[slot];
    el.hidden = false;
    el.className = `nlabel${c.linked ? ' linked' : ''}${c.online ? ' online' : ''}${c.ai ? ' ai' : ''}`;
    el.querySelector('b').textContent = c.name || 'Unnamed';
    const office = c.office && c.office !== 'mayor' ? ` · ${c.office[0].toUpperCase()}${c.office.slice(1)}` : '';
    el.querySelector('small').textContent = `${(c.pop || 0).toLocaleString()} people${office}`;
    el.title = `${c.name} — ${c.ai ? 'computer town' : `Mayor ${c.mayor || '?'}`}. Click for details.`;
    el.dataset.y = String(1.4 + tall * 4);
  }

  setVisible(v) {
    this.visible = v;
    this.group.visible = v;
    this.layer.hidden = !v;
  }

  // Place the HTML labels over the islands.
  update(camera, width, height) {
    if (!this.visible) return;
    for (const c of this.cities) {
      const slot = this.slotOf.get(c.id);
      const el = this.labels[slot];
      const [cx, cz] = slotPos(slot);
      proj.set(cx, +el.dataset.y || 2, cz).project(camera);
      const off = proj.z > 1 || proj.x < -1.1 || proj.x > 1.1 || proj.y < -1.1 || proj.y > 1.1;
      if (off) { el.style.visibility = 'hidden'; continue; }
      el.style.visibility = '';
      el.style.transform = `translate(${((proj.x + 1) / 2) * width}px, ${((1 - proj.y) / 2) * height}px) translate(-50%, -100%)`;
    }
  }
}
