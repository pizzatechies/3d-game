// Entry point: renderer, game loop and the glue between world, view and UI.
import * as THREE from 'three';
import { N, TOOLS } from './config.js';
import { World } from './world.js';
import { Sim } from './sim.js';
import { buildStarterTown } from './starter.js';
import { CityView } from './render/view.js';
import { CameraRig } from './controls.js';
import { ToolController } from './tools.js';
import { Input } from './input.js';
import { UI } from './ui.js';
import { Sound } from './sound.js';

const SAVE_KEY = 'gridhaven-save-v1';
const STEP_MS = [Infinity, 260, 110, 45];
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } },
};

// ---------- renderer & scene ----------
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setClearColor(0x000000, 0);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 0.5, 500);
const hemi = new THREE.HemisphereLight('#e2f2ff', '#62804a', 1.55);
const sun = new THREE.DirectionalLight('#fff3df', 1.9);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.025;
scene.add(hemi, sun, sun.target);
const SUN_DIR = new THREE.Vector3(0.78, 1.15, 0.42).normalize();

function applyTheme() {
  const t = document.documentElement.dataset.theme;
  const dark = t === 'dark' || (!t && window.matchMedia('(prefers-color-scheme: dark)').matches);
  hemi.color.set(dark ? '#a9bde6' : '#e2f2ff');
  hemi.intensity = dark ? 1.05 : 1.55;
  sun.color.set(dark ? '#ffcf9e' : '#fff3df');
  sun.intensity = dark ? 1.5 : 1.9;
}
applyTheme();
new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);

const view = new CityView(scene);
const rig = new CameraRig(camera, canvas);
const sound = new Sound();

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

function updateSun() {
  const half = Math.max(10, Math.min(N * 0.8, rig.dist * 0.95));
  sun.position.copy(rig.target).addScaledVector(SUN_DIR, 80);
  sun.target.position.copy(rig.target);
  const c = sun.shadow.camera;
  if (c.right !== half) {
    c.left = -half; c.right = half; c.top = half; c.bottom = -half;
    c.near = 1; c.far = 200;
    c.updateProjectionMatrix();
  }
}

// ---------- game state ----------
let world = null;
let sim = null;
let speed = 1;
let lastSpeed = 1;
let acc = 0;

const guideDefs = [
  ['road', 'Pick Road (2) and drag to lay a new street'],
  ['zone', 'Zone homes (3) within 3 tiles of it'],
  ['jobs', 'Zone shops (4) or industry (5) for jobs'],
  ['power', 'Add power: a coal plant (6) or wind (7)'],
  ['park', 'Place a park (8) or school (9) near homes'],
  ['grow', 'Grow to 3,000 people'],
];
let guide = guideDefs.map(([id, text]) => ({ id, text, done: false }));

function markGuide(id) {
  const s = guide.find((g) => g.id === id);
  if (!s || s.done) return;
  s.done = true;
  ui.setGuide(guide);
  if (guide.every((g) => g.done)) {
    ui.toast('You have the hang of it. Keep growing!', 'good');
    setTimeout(() => ui.hideGuide(), 2500);
  }
}

const actions = {
  world: () => world,
  setTool,
  setSpeed,
  togglePause: () => setSpeed(speed ? 0 : lastSpeed || 1),
  setOverlay: (m) => { view.overlay.setMode(m); view.overlay.update(world); },
  overlay: () => view.overlay.mode,
  undo: () => {
    const u = world.undo();
    if (u) { sound.play('click'); ui.toast(`Undid: ${u.label}`, 'info', 2200, 'undo'); }
  },
  save: () => save(true),
  load: () => load(true),
  hasSave: () => !!store.get(SAVE_KEY),
  newCity: (town) => { newCity(town); ui.closePanel(); },
  rename: (n) => { world.name = n; ui.update(world); },
  setTax: (t) => { world.tax = t; },
  toggleMute: () => { sound.setMuted(!sound.muted); ui.setMuted(sound.muted); },
  unlockAudio: () => sound.unlock(),
  togglePanel: (p) => ui.togglePanel(p),
  closePanel: () => { if (!ui.panel) return false; ui.closePanel(); return true; },
};

const ui = new UI(actions);
const tools = new ToolController({ world: null, view, ui, sound });
const input = new Input({ canvas, rig, tools, actions });
ui.setMuted(sound.muted);

function setTool(id, quiet = false) {
  tools.setTool(id);
  const t = TOOLS.find((x) => x.id === id);
  ui.setTool(id, !quiet && t && t.hint);
  if (id !== 'inspect' && ui.panel === 'inspect') ui.closePanel();
  canvas.style.cursor = id === 'inspect' ? 'grab' : 'crosshair';
}

function setSpeed(s) {
  if (s > 0) lastSpeed = s;
  speed = s;
  ui.setSpeed(s);
}

function attach(w) {
  world = w;
  sim = new Sim(w);
  view.setWorld(w);
  tools.setWorld(w);
  view.overlay.update(w);
  w.listeners.add((type, data) => {
    if (type === 'rank') { ui.toast(`${w.name} is now a ${data.toLowerCase()}!`, 'rank', 5200); sound.play('rank'); }
    else if (type === 'advice') ui.toast(data, 'warn', 5600, 'advice');
    else if (type === 'month') {
      if (w.month === 0) save(false);
      if (w.stats.pop >= 3000) markGuide('grow');
    } else if (type === 'edit') {
      const l = data.label;
      if (l === 'Road') markGuide('road');
      else if (l === 'Residential zone') markGuide('zone');
      else if (l === 'Commercial zone' || l === 'Industrial zone') markGuide('jobs');
      else if (l === 'Coal power plant' || l === 'Wind turbine') markGuide('power');
      else if (l === 'Park' || l === 'School') markGuide('park');
      sim.refresh();
      view.overlay.update(w);
      ui.update(w);
    }
  });
  ui.update(w);
}

function newCity(town, seed) {
  const w = new World(seed);
  w.generate();
  if (town) buildStarterTown(w, new Sim(w));
  attach(w);
  rig.set({ x: 1, z: 1, yaw: -0.65, pitch: 0.88, dist: town ? 30 : 46 });
  ui.toast(town ? `Welcome to ${w.name}. The town needs room to grow.` : 'Fresh land. Start with a road.', 'good');
  guide = guideDefs.map(([id, text]) => ({ id, text, done: false }));
  ui.setGuide(guide);
}

function save(manual) {
  const ok = store.set(SAVE_KEY, JSON.stringify({ w: world.serialize(), cam: rig.get(), guide: guide.map((g) => g.done) }));
  if (manual) ui.toast(ok ? 'City saved in this browser.' : 'This browser would not let the game save.', ok ? 'good' : 'warn');
}

function load(manual) {
  const raw = store.get(SAVE_KEY);
  if (!raw) return false;
  try {
    const d = JSON.parse(raw);
    attach(World.deserialize(d.w));
    if (d.cam) rig.set(d.cam);
    guide = guideDefs.map(([id, text], k) => ({ id, text, done: !!(d.guide && d.guide[k]) }));
    ui.setGuide(guide);
    if (manual) { ui.toast(`Loaded ${world.name}.`, 'good'); ui.closePanel(); }
    return true;
  } catch (err) {
    console.warn('Save could not be loaded', err);
    if (manual) ui.toast('That save could not be loaded.', 'warn');
    return false;
  }
}

// ---------- boot ----------
if (!load(false)) newCity(true);
setTool('inspect', true);
setSpeed(1);
if (!ui.guideHidden()) ui.showGuide(); else ui.hideGuide();
document.addEventListener('visibilitychange', () => { if (document.hidden && world) save(false); });

let last = performance.now();
let uiClock = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  input.update(dt);
  rig.update(dt);
  let stepped = false;
  if (speed > 0) {
    acc += dt * 1000;
    const ms = STEP_MS[speed];
    let n = 0;
    while (acc >= ms && n < 6) { sim.step(); acc -= ms; n++; stepped = true; }
    if (n === 6) acc = 0;
  }
  view.sync();
  view.update(dt, world.stats);
  uiClock += dt;
  if (stepped && uiClock > 0.2) {
    uiClock = 0;
    ui.update(world);
    if (view.overlay.mode !== 'none') view.overlay.update(world);
    tools.refreshInspect();
  }
  updateSun();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame((t) => { last = t; ui.loaded(); frame(t); });

// for debugging in the console
window.gridhaven = { get world() { return world; }, get sim() { return sim; }, view, rig, renderer, newCity, setSpeed };
