// Day/night cycle: moves the sun and moon, tints the lights and sky, and
// drives the night uniforms that light windows, street lamps and headlights.
import * as THREE from 'three';
import { SURF_VERTEX_DECL, SURF_VERTEX_MAIN, SURF_FRAGMENT_DECL, SURF_FRAGMENT_MAIN } from './render/surfaces.js';

export const glowUniforms = {
  uNight: { value: 0 },
  uLit: { value: 0.8 },
};

// [hour, skyTop, skyBottom, sunColor, sunIntensity, hemiSky, hemiGround, hemiIntensity]
const KEYS = [
  [0, '#0a1330', '#1d2a52', '#9db4ff', 0.32, '#4d63a8', '#1a2030', 0.42],
  [4.5, '#111a3d', '#2a3263', '#9db4ff', 0.3, '#4d63a8', '#1a2030', 0.42],
  [6, '#4a64a8', '#f0a878', '#ffb27a', 0.75, '#b9b6d6', '#4c5a3c', 0.95],
  [7.5, '#86c6f8', '#e4f2ff', '#ffe6c4', 1.6, '#dcecff', '#5f7d48', 1.4],
  [9, '#8fd0ff', '#e6f6ff', '#fff3df', 1.9, '#e2f2ff', '#62804a', 1.55],
  [16.5, '#8fd0ff', '#e6f6ff', '#fff3df', 1.9, '#e2f2ff', '#62804a', 1.55],
  [18, '#6a8fd0', '#ffc28a', '#ffb070', 1.25, '#f2d2bd', '#5f6a45', 1.15],
  [19.2, '#34427e', '#e0866a', '#ff8a5a', 0.55, '#a9a0c8', '#3c4434', 0.8],
  [20.5, '#141d45', '#3a3a70', '#9db4ff', 0.3, '#5568a8', '#1a2030', 0.5],
  [24, '#0a1330', '#1d2a52', '#9db4ff', 0.32, '#4d63a8', '#1a2030', 0.42],
];
const parsed = KEYS.map(([h, ...rest]) => [h, ...rest.map((v) => (typeof v === 'string' ? new THREE.Color(v) : v))]);

const c1 = new THREE.Color();
const tmp = { top: new THREE.Color(), bot: new THREE.Color(), sun: new THREE.Color(), hs: new THREE.Color(), hg: new THREE.Color() };

function sample(hour) {
  let i = 0;
  while (i < parsed.length - 2 && parsed[i + 1][0] <= hour) i++;
  const a = parsed[i], b = parsed[i + 1];
  const t = (hour - a[0]) / Math.max(0.0001, b[0] - a[0]);
  tmp.top.copy(a[1]).lerp(b[1], t);
  tmp.bot.copy(a[2]).lerp(b[2], t);
  tmp.sun.copy(a[3]).lerp(b[3], t);
  tmp.hs.copy(a[5]).lerp(b[5], t);
  tmp.hg.copy(a[6]).lerp(b[6], t);
  return { sunI: a[4] + (b[4] - a[4]) * t, hemiI: a[7] + (b[7] - a[7]) * t };
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class DayNight {
  constructor({ sun, hemi, scene, skyEl }) {
    this.sun = sun;
    this.hemi = hemi;
    this.skyEl = skyEl;
    this.hour = 9.5;
    this.mode = 'cycle'; // cycle | day | night
    this.dayLength = 300; // seconds per day at normal speed
    this.dir = new THREE.Vector3(0, 1, 0);
    this.skyClock = 0;
    this.stars = makeStars();
    scene.add(this.stars);
    try { this.mode = localStorage.getItem('gridhaven-sky') || 'cycle'; } catch { /* storage unavailable */ }
  }

  setMode(m) {
    this.mode = m;
    try { localStorage.setItem('gridhaven-sky', m); } catch { /* ignore */ }
  }

  effectiveHour() {
    if (this.mode === 'day') return 12.5;
    if (this.mode === 'night') return 22.5;
    return this.hour;
  }

  update(dt, speedMul) {
    if (this.mode === 'cycle') this.hour = (this.hour + (dt * speedMul * 24) / this.dayLength) % 24;
    const h = this.effectiveHour();
    const { sunI, hemiI } = sample(h);
    // sun arc: rises in the east (+x), sets in the west (-x), leaning south
    const a = ((h - 6) / 12) * Math.PI;
    const up = Math.sin(a);
    if (up > -0.02) {
      this.dir.set(Math.cos(a) * 0.85, Math.max(0.08, up) * 1.15, 0.38 + 0.2 * Math.cos(a)).normalize();
    } else {
      const m = a - Math.PI; // moon follows the opposite arc
      this.dir.set(Math.cos(m) * 0.7, Math.max(0.25, Math.sin(m)) * 1.2, -0.35).normalize();
    }
    this.sun.color.copy(tmp.sun);
    this.sun.intensity = sunI;
    this.hemi.color.copy(tmp.hs);
    this.hemi.groundColor.copy(tmp.hg);
    this.hemi.intensity = hemiI;

    const night = h >= 12 ? smooth(17.8, 19.6, h) : 1 - smooth(5.2, 6.8, h);
    glowUniforms.uNight.value = night;
    // fewer lights late at night
    const late = h < 12 ? 1 - smooth(0.0, 4.0, h) * 0.5 : 1 - smooth(21.5, 24, h) * 0.2;
    glowUniforms.uLit.value = 0.6 * late;
    this.night = night;
    this.stars.material.opacity = Math.max(0, night - 0.15);
    this.stars.visible = night > 0.16;

    this.skyClock -= dt;
    if (this.skyClock <= 0 && this.skyEl) {
      this.skyClock = 0.25;
      this.skyEl.style.background = `linear-gradient(#${tmp.top.getHexString()}, #${tmp.bot.getHexString()})`;
    }
  }

  clockText() {
    const h = this.effectiveHour();
    const hh = Math.floor(h), mm = Math.floor((h - hh) * 6) * 10;
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }

  isNight() { return this.night > 0.5; }
}

function makeStars() {
  const n = 500;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = Math.random() * Math.PI * 2;
    const v = Math.random() * 0.85 + 0.12;
    const r = 320;
    pos[i * 3] = Math.cos(u) * Math.cos(v) * r;
    pos[i * 3 + 1] = Math.sin(v) * r - 40;
    pos[i * 3 + 2] = Math.sin(u) * Math.cos(v) * r;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ color: '#ffffff', size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false });
  const p = new THREE.Points(g, m);
  p.renderOrder = -1;
  p.frustumCulled = false;
  return p;
}

// Patch a vertex-coloured material so parts tagged with the `glow` attribute
// light up at night: 1 = windows (some floors lit), 2 = lamps and headlights,
// 3 = red tail lights.
export function addNightGlow(material) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = glowUniforms.uNight;
    shader.uniforms.uLit = glowUniforms.uLit;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute float glow;
varying float vGlowType;
varying vec3 vObjPos;
varying vec3 vObjN;
varying vec2 vInstXZ;${SURF_VERTEX_DECL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>${SURF_VERTEX_MAIN}
vGlowType = glow;
vObjPos = position;
vObjN = objectNormal;
#ifdef USE_INSTANCING
vInstXZ = instanceMatrix[3].xz;
#else
vInstXZ = modelMatrix[3].xz;
#endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uNight;
uniform float uLit;
varying float vGlowType;
varying vec3 vObjPos;
varying vec3 vObjN;
varying vec2 vInstXZ;
float nightHash(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}${SURF_FRAGMENT_DECL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>${SURF_FRAGMENT_MAIN}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if (uNight > 0.001 && vGlowType > 0.5) {
  // one random on/off per window: building position + window cell
  vec2 inst = floor(vInstXZ * 2.0 + 0.5);
  // cells run along the face, so the face's own plane never splits a window
  bool sideX = abs(vObjN.x) > 0.5;
  float along = sideX ? vObjPos.z : vObjPos.x;
  float face = sideX ? sign(vObjN.x) : 2.0 + sign(vObjN.z);
  vec3 cell = vec3(floor(along * 6.0 + 0.5), floor(vObjPos.y / 0.15 + 0.5), face);
  float hsh = nightHash(cell + vec3(inst.x * 17.0, inst.y * 5.0, inst.x + inst.y * 31.0) + 0.37);
  float warm = nightHash(cell.yzx + vec3(inst, 3.1));
  float win = step(vGlowType, 1.5) * step(hsh, uLit) * step(abs(vObjN.y), 0.5) * surfPane;
  float lamp = step(1.5, vGlowType) * step(vGlowType, 2.5);
  float tail = step(2.5, vGlowType);
  vec3 winCol = mix(vec3(1.0, 0.62, 0.26), vec3(0.85, 0.9, 1.0), step(0.85, warm)) * (0.55 + 0.3 * warm);
  totalEmissiveRadiance += uNight * (win * winCol + lamp * vec3(1.0, 0.88, 0.6) * 1.4 + tail * vec3(1.0, 0.12, 0.08));
}`);
  };
  material.customProgramCacheKey = () => 'night-glow-surf';
  return material;
}
