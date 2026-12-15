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
import { DayNight } from './daynight.js';
import { Politics, OFFICES } from './politics.js';
import { Region } from './region/region.js';
import { findBackend, parseServer, saveServer, serverBackend, probeServer } from './region/store.js';
import { personName, townName } from './names.js';
import { initRotateHint } from './rotate.js';

// storage keys (and the gridhaven* hooks the apps call) keep the game's
// first name, so cities saved before the rename still load
const SAVE_KEY = 'gridhaven-save-v1';
const STEP_MS = [Infinity, 260, 110, 45];
const SKY_SPEED = [0, 1, 2, 3.5];
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } },
};

// ---------- renderer & scene ----------
initRotateHint();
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
const sky = new DayNight({ sun, hemi, scene, skyEl: document.getElementById('sky') });

const view = new CityView(scene);
const rig = new CameraRig(camera, canvas);
const sound = new Sound();

let vw = 1, vh = 1;
function resize() {
  vw = window.innerWidth; vh = window.innerHeight;
  renderer.setSize(vw, vh, false);
  camera.aspect = vw / vh;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

function updateSun() {
  const half = Math.max(10, Math.min(N * 0.8, rig.dist * 0.95));
  sun.position.copy(rig.target).addScaledVector(sky.dir, 80);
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
let politics = null;
let region = null;
let speed = 1;
let lastSpeed = 1;
let acc = 0;
let pausedForModal = null;
let unreadChat = false;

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

const unlocked = () => new Set(politics && politics.office === 'president' ? ['president'] : []);

const say = (r) => { if (r && r.msg) ui.toast(r.msg, r.ok ? 'good' : 'warn'); if (r && r.ok) sound.play('build'); ui.update(world); refreshRegion(); };

const actions = {
  world: () => world,
  politics: () => politics,
  region: () => region,
  setTool,
  setSpeed,
  togglePause: () => setSpeed(speed ? 0 : lastSpeed || 1),
  setOverlay: (m) => { view.overlay.setMode(m); view.overlay.update(world); },
  overlay: () => view.overlay.mode,
  skyMode: () => sky.mode,
  setSky: (m) => { sky.setMode(m); sound.play('click'); },
  cycleSky: () => {
    const order = ['cycle', 'day', 'night'];
    const m = order[(order.indexOf(sky.mode) + 1) % 3];
    sky.setMode(m);
    ui.toast({ cycle: 'Day and night cycle', day: 'Always day', night: 'Always night' }[m], 'info', 1800, 'sky');
    if (ui.panel === 'views') ui.renderViews();
  },
  upgrade: (street) => tools.upgradeHere(street),
  undo: () => {
    const u = world.undo();
    if (u) { sound.play('click'); ui.toast(`Undid: ${u.label}`, 'info', 2200, 'undo'); }
  },
  save: () => save(true),
  load: () => load(true),
  hasSave: () => !!store.get(SAVE_KEY),
  rename: (n) => { world.name = n.slice(0, 24); ui.update(world); },
  renameMayor: (n) => { world.mayor = n.slice(0, 24); ui.update(world); },
  namesChanged: () => { region.publish(true); if (politics.office === 'governor' && region.mode === 'online') region.writeGovernor(region.me); },
  randomName: (k) => (k === 'city' ? townName(Math.random) : personName(Math.random)),
  found: ({ city, mayor, town, first }) => {
    if (!(first && town)) newCity(town);
    world.name = city.slice(0, 24);
    world.mayor = mayor.slice(0, 24);
    ui.update(world);
    region.publish(true);
    ui.toast(`Welcome, Mayor ${world.mayor}. ${town ? `${world.name} needs room to grow.` : 'Fresh land: start with a road.'}`, 'good', 5000);
    save(false);
  },
  setTax: (t) => { world.tax = t; },
  toggleMute: () => { sound.setMuted(!sound.muted); ui.setMuted(sound.muted); },
  unlockAudio: () => sound.unlock(),
  togglePanel: (p) => {
    ui.togglePanel(p);
    if (p === 'region' && ui.panel === 'region') { unreadChat = false; updateBadge(); }
  },
  closePanel: () => { if (ui.modalOpen()) return true; if (!ui.panel) return false; ui.closePanel(); return true; },
  modalOpen: () => ui.modalOpen(),
  modalClosed: () => {
    if (pausedForModal !== null) { setSpeed(pausedForModal); pausedForModal = null; }
  },
  // politics
  run: () => { if (politics.run()) { sound.play('click'); ui.toast(`You are running for ${OFFICES[politics.nextOffice()].name}. The vote is in November.`, 'good'); } ui.update(world); },
  withdraw: () => { politics.withdraw(); ui.update(world); },
  setPolicy: (k) => { if (politics.setPolicy(k)) { sound.play('click'); ui.update(world); } },
  // region
  regionCreate: () => {
    const code = region.createOnline();
    if (code) { ui.toast(`Region ${code} created. Share the code with friends.`, 'good', 6000); sound.play('rank'); }
    ui.renderRegion(true);
  },
  regionJoin: (code) => {
    if (region.join(code)) { ui.toast(`Joined region ${region.code}.`, 'good'); sound.play('rank'); } else ui.toast('That code does not look right.', 'warn');
    ui.renderRegion(true);
  },
  // a server picked by address: offered where the page has no server of its own
  canPickServer: () => location.protocol === 'file:' || !!window.GRIDHAVEN_APP || !!region.backend?.remote,
  setServer: async (addr) => {
    if (region.mode === 'online') { ui.toast('Leave your region before changing server.', 'warn'); return; }
    const t = String(addr || '').trim();
    if (!t) {
      saveServer('');
      region.setBackend(null);
      ui.toast('Playing offline. Computer towns are your neighbours.', 'info');
      ui.renderRegion(true);
      return;
    }
    const srv = parseServer(t);
    if (!srv) { ui.toast('That server address does not look right.', 'warn'); return; }
    ui.toast(`Checking ${srv.label}…`, 'info', 2500);
    if (!(await probeServer(srv))) { ui.toast(`No Civitas server answered at ${srv.label}.`, 'warn', 5000); return; }
    saveServer(srv.label);
    region.setBackend(serverBackend(srv));
    ui.toast(`Connected to ${srv.label}. Create a region or join a friend's.`, 'good', 5000);
    sound.play('rank');
    ui.renderRegion(true);
  },
  regionLeave: () => { region.leave(); ui.toast('You left the region. Computer towns are your neighbours again.', 'info'); ui.renderRegion(true); },
  copyCode: () => {
    const code = region.code;
    const done = () => ui.toast(`Copied ${code}`, 'good', 2000, 'copy');
    const fallback = () => {
      const el = document.getElementById('rgCode');
      if (el) { const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
      ui.toast('Code selected: copy it with Ctrl+C or a long press.', 'info', 3500, 'copy');
    };
    try { navigator.clipboard.writeText(code).then(done, fallback); } catch { fallback(); }
  },
  connect: (id) => say(region.connectHighway(id)),
  disconnect: (id) => { region.removeHighway(id); ui.toast('Highway closed.', 'info'); refreshRegion(); },
  deal: (id, kind, mw) => say(region.proposeDeal(id, kind, mw)),
  acceptDeal: (id) => { region.acceptDeal(id); sound.play('build'); refreshRegion(); },
  endDeal: (id) => { region.endDeal(id); refreshRegion(); },
  gift: (id, amount) => { const r = region.gift(id, amount); if (r.ok) ui.moneyFloat(-amount); say(r); },
  endorse: (id) => { region.endorse(id); refreshRegion(); },
  say: (text) => region.say(text),
};

const ui = new UI(actions);
const tools = new ToolController({ world: null, view, ui, sound });
const input = new Input({ canvas, rig, tools, actions });
ui.setMuted(sound.muted);
view.neighbors.onPick = () => { if (ui.panel !== 'region') actions.togglePanel('region'); };

function setTool(id, quiet = false) {
  const t = TOOLS.find((x) => x.id === id);
  if (t && t.locked && !unlocked().has(t.locked)) {
    ui.toast('Only a President can build the Capitol.', 'warn', 2600, 'hint');
    return;
  }
  tools.setTool(id);
  ui.setTool(id, !quiet && t && t.hint);
  if (id !== 'inspect' && ui.panel === 'inspect') ui.closePanel();
  canvas.style.cursor = id === 'inspect' ? 'grab' : 'crosshair';
}

function setSpeed(s) {
  if (s > 0) lastSpeed = s;
  speed = s;
  ui.setSpeed(s);
}

function pauseForModal() {
  if (pausedForModal === null) pausedForModal = speed;
  setSpeed(0);
}

// Redraw the neighbours and the Region panel. Monthly number changes are
// "soft" and drawn at most every few seconds; actions redraw at once.
let regionTimer = 0;
let lastSoft = 0;
function refreshRegion(soft = false) {
  if (soft && performance.now() - lastSoft < 2500) { updateBadge(); return; }
  if (regionTimer) return;
  regionTimer = requestAnimationFrame(() => {
    regionTimer = 0;
    lastSoft = performance.now();
    view.neighbors.setCities(region.viewList());
    ui.refreshPanel('region');
    updateBadge();
  });
}

function updateBadge() {
  const me = region.me;
  const offers = region.deals().filter((d) => d.status === 'offer' && d.by !== me).length;
  ui.setRegionBadge(offers + (unreadChat ? 1 : 0), region.status);
}

function onPolitics(e) {
  if (e.type === 'campaign') {
    const c = e.campaign;
    if (c.uncontested) ui.toast('Election in November. Nobody is running against you.', 'info', 5000);
    else ui.toast(`Election in November: ${c.rival.name} ${c.platform}.`, 'warn', 6500, 'campaign');
  } else if (e.type === 'election') {
    if (e.won && e.kind === 'reelect') {
      ui.toast(e.uncontested ? `Re-elected ${OFFICES[e.office].name}, unopposed.` : `Re-elected ${OFFICES[e.office].name} with ${e.share}% of the vote!`, 'rank', 5200);
      sound.play('rank');
    } else {
      if (e.won) sound.play('rank'); else sound.play('error');
      pauseForModal();
      ui.showElection(e, {
        onNew: () => ui.showFound(false, { town: true }),
        onStay: () => { politics.stayOn(); ui.update(world); },
      });
    }
    ui.buildTools(unlocked());
    ui.setTool(tools.tool.id);
    region.publish(true);
  } else if (e.type === 'office') {
    ui.toast(e.why || `You are now ${OFFICES[e.office].name}.`, e.office === 'mayor' ? 'warn' : 'rank', 5200);
    ui.buildTools(unlocked());
    ui.setTool(tools.tool.id);
    if (e.office !== 'president' && tools.tool.id === 'capitol') setTool('inspect', true);
  }
  ui.update(world);
  ui.refreshPanel('office');
}

function attach(w) {
  world = w;
  sim = new Sim(w);
  if (!region) {
    region = new Region({ world: w, toast: (...a) => ui.toast(...a), sound });
    region.on((what) => {
      if (what === 'chat-new' && ui.panel !== 'region') { unreadChat = true; sound.play('click'); }
      if (what === 'status' || what === 'backend' || what === 'mode') ui.refreshPanel('region');
      refreshRegion(what === 'month' || what === 'cities');
    });
  } else region.attach(w);
  politics = new Politics(w, region);
  region.politics = politics;
  region.recompute();
  politics.refreshPerks();
  sim.refresh();
  sky.hour = typeof w.hour === 'number' ? w.hour : 9.5;
  view.setWorld(w);
  tools.setWorld(w);
  view.overlay.update(w);
  ui.buildTools(unlocked());
  w.listeners.add((type, data) => {
    if (type === 'rank') { ui.toast(`${w.name} is now a ${data.toLowerCase()}!`, 'rank', 5200); sound.play('rank'); }
    else if (type === 'advice') ui.toast(data, 'warn', 5600, 'advice');
    else if (type === 'month') {
      region.monthly();
      politics.monthly();
      if (w.month === 0) save(false);
      if (w.stats.pop >= 3000) markGuide('grow');
      ui.refreshPanel('office');
      refreshRegion(true);
    } else if (type === 'politics') onPolitics(data);
    else if (type === 'edit') {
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
  refreshRegion();
  ui.update(w);
}

function newCity(town, seed) {
  // a new city takes the place of the old one in an online region
  const code = region && region.mode === 'online' ? region.code : null;
  if (code) region.leaveCurrent();
  const w = new World(seed);
  w.generate();
  if (town) buildStarterTown(w, new Sim(w));
  w.mayor = world ? world.mayor : 'Mayor';
  attach(w);
  if (code) region.join(code);
  rig.set({ x: 1, z: 1, yaw: -0.65, pitch: 0.88, dist: town ? 30 : 46 });
  guide = guideDefs.map(([id, text]) => ({ id, text, done: false }));
  ui.setGuide(guide);
  if (ui.panel) ui.closePanel();
}

function save(manual) {
  world.hour = sky.hour;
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
let firstRun = false;
if (!load(false)) { newCity(true); firstRun = true; }
setTool('inspect', true);
setSpeed(1);
if (firstRun) {
  pauseForModal();
  ui.showFound(true, { city: townName(Math.random), mayor: personName(Math.random), town: true });
}
else if (world.mayor === 'Mayor') ui.toast('New: give your mayor a name in the city menu (top left), then win elections in Office.', 'info', 7000);
if (!ui.guideHidden()) ui.showGuide(); else ui.hideGuide();
document.addEventListener('visibilitychange', () => { if (document.hidden && world) save(false); });

// Android back button (see android/): close what is open, else let the app exit.
window.gridhavenBack = () => {
  if (ui.modalOpen()) return true;
  if (tools.drag) { tools.cancel(); return true; }
  if (ui.panel) { ui.closePanel(); return true; }
  if (tools.tool.id !== 'inspect') { setTool('inspect'); return true; }
  save(false);
  return false;
};

findBackend().then((b) => {
  region.setBackend(b);
  if (b && b.kind === 'server' && !b.remote && 'serviceWorker' in navigator && window.top === window) {
    const l = document.createElement('link');
    l.rel = 'manifest';
    l.href = 'manifest.webmanifest';
    document.head.appendChild(l);
    const t = document.createElement('link');
    t.rel = 'apple-touch-icon';
    t.href = 'apple-touch-icon.png';
    document.head.appendChild(t);
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  refreshRegion();
});

let last = performance.now();
let uiClock = 0;
let slowClock = 0;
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
  sky.update(dt, SKY_SPEED[speed]);
  view.sync();
  view.setFocus(rig.target.x, rig.target.z, rig.dist);
  view.update(dt, world.stats);
  view.neighbors.update(camera, vw, vh);
  uiClock += dt;
  if (stepped && uiClock > 0.2) {
    uiClock = 0;
    ui.update(world);
    if (view.overlay.mode !== 'none') view.overlay.update(world);
    tools.refreshInspect();
  }
  slowClock += dt;
  if (slowClock > 0.25) {
    slowClock = 0;
    ui.setClock(sky.clockText(), sky.isNight());
    region.publish();
  }
  updateSun();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame((t) => { last = t; ui.loaded(); frame(t); });

// for debugging in the console
window.gridhaven = {
  get world() { return world; }, get sim() { return sim; }, get politics() { return politics; }, get region() { return region; },
  view, rig, renderer, sky, newCity, setSpeed, save,
};
