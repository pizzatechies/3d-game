// Mouse, touch and keyboard handling: camera gestures vs. tool gestures.
import { N, TOOLS } from './config.js';

export class Input {
  constructor({ canvas, rig, tools, actions }) {
    this.c = canvas;
    this.rig = rig;
    this.tools = tools;
    this.a = actions;
    this.pointers = new Map();
    this.mode = null;
    this.grab = null;
    this.down = null;
    this.last = null;
    this.mouse = null;
    this.keys = new Set();
    this.space = false;
    this.bind();
  }

  tileAt(cx, cy) {
    const p = this.rig.groundAt(cx, cy);
    if (!p) return null;
    const x = Math.floor(p.x + N / 2), z = Math.floor(p.z + N / 2);
    if (x < 0 || z < 0 || x >= N || z >= N) return null;
    return [x, z];
  }

  pinchInfo() {
    const [a, b] = [...this.pointers.values()];
    return {
      d: Math.hypot(b.x - a.x, b.y - a.y),
      ang: Math.atan2(b.y - a.y, b.x - a.x),
      mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2,
    };
  }

  bind() {
    const c = this.c;
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => this.onDown(e));
    c.addEventListener('pointermove', (e) => this.onMove(e));
    c.addEventListener('pointerup', (e) => this.onUp(e, false));
    c.addEventListener('pointercancel', (e) => this.onUp(e, true));
    c.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !this.mode) { this.mouse = null; this.tools.hover(null); } });
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      const dy = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
      this.rig.zoom(Math.exp(dy * 0.0012), e.clientX, e.clientY);
    }, { passive: false });
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => { this.keys.clear(); this.space = false; });
  }

  onDown(e) {
    this.a.unlockAudio();
    this.c.setPointerCapture?.(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2) {
      this.tools.cancel();
      this.mode = 'pinch';
      this.pinch = this.pinchInfo();
      this.grab = this.rig.groundAt(this.pinch.mx, this.pinch.my);
      return;
    }
    if (this.pointers.size > 2) return;
    this.down = [e.clientX, e.clientY];
    this.last = [e.clientX, e.clientY];
    const inspect = this.tools.tool.id === 'inspect';
    if (e.button === 2) {
      this.tools.cancel();
      this.mode = 'rotate';
    } else if (e.button === 1 || this.space || (e.button === 0 && inspect)) {
      this.mode = e.button === 0 && inspect && !this.space ? 'click' : 'pan';
      this.grab = this.rig.groundAt(e.clientX, e.clientY);
    } else if (e.button === 0) {
      this.mode = 'tool';
      this.tools.dragStart(this.tileAt(e.clientX, e.clientY), e.clientX, e.clientY);
    }
  }

  onMove(e) {
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (e.pointerType === 'mouse') this.mouse = [e.clientX, e.clientY];
    const m = this.mode;
    if (m === 'pinch') {
      if (this.pointers.size < 2) return;
      const p = this.pinchInfo();
      const rig = this.rig;
      rig.zoom(this.pinch.d / Math.max(10, p.d));
      rig.rotate(-(p.ang - this.pinch.ang));
      rig.snap();
      if (this.grab) rig.dragTo(this.grab, p.mx, p.my);
      this.pinch = p;
      return;
    }
    if (m === 'rotate') {
      const dx = e.clientX - this.last[0], dy = e.clientY - this.last[1];
      this.rig.rotate(-dx * 0.007, dy * 0.005);
      this.last = [e.clientX, e.clientY];
      return;
    }
    if (m === 'click' && Math.hypot(e.clientX - this.down[0], e.clientY - this.down[1]) > 6) this.mode = 'pan';
    if (this.mode === 'pan') {
      if (this.grab) this.rig.dragTo(this.grab, e.clientX, e.clientY);
      return;
    }
    if (m === 'tool') { this.tools.dragMove(this.tileAt(e.clientX, e.clientY), e.clientX, e.clientY); return; }
    if (!m && e.pointerType === 'mouse') this.tools.hover(this.tileAt(e.clientX, e.clientY), e.clientX, e.clientY);
  }

  onUp(e, cancelled) {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.delete(e.pointerId);
    const m = this.mode;
    if (m === 'pinch') {
      if (this.pointers.size === 0) this.mode = null;
      else this.mode = 'done'; // ignore the remaining finger until lifted
      return;
    }
    if (this.pointers.size > 0) return;
    this.mode = null;
    if (m === 'tool') {
      if (cancelled) this.tools.cancel(); else this.tools.dragEnd();
      if (e.pointerType !== 'mouse') this.tools.hover(null);
    }
    if (m === 'click' && !cancelled) this.tools.dragStart(this.tileAt(e.clientX, e.clientY), e.clientX, e.clientY);
  }

  onKey(e, isDown) {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (this.a.modalOpen?.()) return;
    const k = e.key.toLowerCase();
    if (k === ' ') { this.space = isDown; e.preventDefault(); return; }
    const held = ['w', 'a', 's', 'd', 'q', 'e', 'r', 'f', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', '+', '=', '-', '_'];
    if (held.includes(k) && !e.ctrlKey && !e.metaKey) {
      if (isDown) this.keys.add(k); else this.keys.delete(k);
      if (k.startsWith('arrow')) e.preventDefault();
      return;
    }
    if (!isDown) return;
    if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); this.a.undo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tool = TOOLS.find((t) => t.key === e.key);
    if (tool) { this.a.setTool(tool.id); return; }
    if (k === 'escape') {
      if (this.tools.drag) this.tools.cancel();
      else if (!this.a.closePanel()) this.a.setTool('inspect');
    }
    if (k === 'p') this.a.togglePause();
    if (k === 'v') this.a.togglePanel('views');
    if (k === 'b') this.a.togglePanel('budget');
    if (k === 'o') this.a.togglePanel('office');
    if (k === 'g') this.a.togglePanel('region');
    if (k === 'n') this.a.cycleSky?.();
  }

  update(dt) {
    if (!this.keys.size) return;
    const has = (...ks) => ks.some((k) => this.keys.has(k));
    let dx = 0, dz = 0;
    if (has('w', 'arrowup')) dz += 1;
    if (has('s', 'arrowdown')) dz -= 1;
    if (has('a', 'arrowleft')) dx -= 1;
    if (has('d', 'arrowright')) dx += 1;
    if (dx || dz) this.rig.panScreen(dx * dt * 0.9, dz * dt * 0.9);
    if (has('q')) this.rig.rotate(dt * 1.6);
    if (has('e')) this.rig.rotate(-dt * 1.6);
    if (has('r', '+', '=')) this.rig.zoom(Math.exp(-dt * 1.6));
    if (has('f', '-', '_')) this.rig.zoom(Math.exp(dt * 1.6));
    if (this.mouse && !this.mode) this.tools.hover(this.tileAt(...this.mouse), ...this.mouse);
  }
}
