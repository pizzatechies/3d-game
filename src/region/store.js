// Shared document stores for online regions, with an outbox so writes made
// while offline are kept and sent once the connection comes back.
//
//  - ArtifactStore: the artifact platform's shared `db` (when the game runs
//    as a Claude artifact).
//  - SocketStore: the small WebSocket server in server/ (when the game is
//    served by `npm start`).
//
// Both offer the same API: watch(collection, query, cb), watchDoc(path, cb),
// set(path, data), update(path, data), del(path), and status callbacks.

const OUTBOX_KEY = 'gridhaven-outbox';

const ls = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } },
};

class Outbox {
  constructor() {
    this.send = null;
    this.owner = null;
    this.ops = [];
    try { this.ops = JSON.parse(ls.get(OUTBOX_KEY) || '[]'); } catch { this.ops = []; }
    if (!Array.isArray(this.ops)) this.ops = [];
    this.busy = false;
    this.retry = 0;
    this.timer = null;
    this.onState = null;
  }

  get size() { return this.ops.length; }

  push(op) {
    // a later set or delete of the same document replaces what is queued
    if (op.op !== 'update') this.ops = this.ops.filter((o) => o.path !== op.path);
    this.ops.push(op);
    if (this.ops.length > 200) this.ops.splice(0, this.ops.length - 200);
    this.save();
    this.flush();
  }

  save() { ls.set(OUTBOX_KEY, JSON.stringify(this.ops)); }

  bind(owner, send, onState) {
    this.owner = owner;
    this.send = send;
    this.onState = onState;
    this.retry = 0;
  }

  unbind(owner) {
    if (this.owner !== owner) return;
    this.owner = null;
    this.send = null;
    this.onState = null;
    clearTimeout(this.timer);
  }

  async flush() {
    if (this.busy || !this.ops.length || !this.send) return;
    this.busy = true;
    clearTimeout(this.timer);
    while (this.ops.length && this.send) {
      const op = this.ops[0];
      const send = this.send;
      let res;
      try { res = await send(op); } catch (e) { res = { ok: false, retry: true, error: e }; }
      if (res.ok || !res.retry) {
        this.ops.shift();
        this.save();
        if (!res.ok) this.onState?.({ rejected: op, error: res.error });
        else this.onState?.({ sent: op });
        this.retry = 0;
      } else {
        this.retry = Math.min(this.retry + 1, 6);
        this.onState?.({ offline: true });
        clearTimeout(this.timer);
        this.timer = setTimeout(() => this.flush(), 1000 * 2 ** this.retry);
        break;
      }
    }
    this.busy = false;
  }
}

// One outbox for the page: whichever store is current sends it.
let shared = null;

class BaseStore {
  constructor() {
    this.status = 'connecting'; // connecting | online | offline | readonly
    this.listeners = new Set();
    if (!shared) shared = new Outbox();
    this.outbox = shared;
    this.outbox.bind(this, (op) => this.apply(op), (s) => {
      if (s.offline) this.setStatus('offline');
      else if (s.rejected) { if (s.error?.code === 'invalid_argument') this.setStatus('readonly'); }
      else if (s.sent && this.status !== 'readonly') this.setStatus('online');
    });
    this.onOnline = () => this.outbox.flush();
    this.onOffline = () => this.setStatus('offline');
    window.addEventListener('online', this.onOnline);
    window.addEventListener('offline', this.onOffline);
  }

  release() {
    this.outbox.unbind(this);
    window.removeEventListener('online', this.onOnline);
    window.removeEventListener('offline', this.onOffline);
    this.listeners.clear();
  }

  onStatus(cb) { this.listeners.add(cb); return () => this.listeners.delete(cb); }
  setStatus(s) {
    if (this.status === s) return;
    if (this.status === 'readonly' && s === 'online') return;
    this.status = s;
    for (const f of this.listeners) f(s);
  }

  set(path, data) { this.outbox.push({ op: 'set', path, data }); }
  update(path, data) { this.outbox.push({ op: 'update', path, data }); }
  del(path) { this.outbox.push({ op: 'delete', path }); }
  pending() { return this.outbox.size; }
}

// ---------- artifact db ----------
export class ArtifactStore extends BaseStore {
  constructor(db) {
    super();
    this.db = db;
    this.kind = 'artifact';
    this.outbox.flush();
  }

  async apply(op) {
    try {
      const ref = this.db.doc(op.path);
      if (op.op === 'set') await ref.set(op.data);
      else if (op.op === 'update') await ref.update(op.data);
      else await ref.delete();
      return { ok: true };
    } catch (e) {
      const code = e && e.code;
      // an update to a document that is gone cannot succeed: drop it
      const retry = !code || code === 'unavailable' || code === 'resource_exhausted';
      return { ok: false, retry, error: e };
    }
  }

  query(col, q = {}) {
    let ref = this.db.collection(col);
    if (q.where) ref = ref.where(...q.where);
    if (q.orderBy) ref = ref.orderBy(...q.orderBy);
    if (q.limit) ref = ref.limit(q.limit);
    return ref;
  }

  watch(col, q, cb) {
    let timer = setTimeout(() => this.setStatus('offline'), 10000);
    return this.query(col, q).onSnapshot((snap) => {
      if (!snap.metadata.fromCache) { clearTimeout(timer); timer = null; if (this.status !== 'readonly') this.setStatus(navigator.onLine === false ? 'offline' : 'online'); }
      cb(snap.docs.map((d) => ({ id: d.id, data: d.data() || {} })), snap.metadata.fromCache);
    }, (err) => {
      clearTimeout(timer);
      console.warn('Region feed stopped', err);
      this.setStatus('offline');
    });
  }

  watchDoc(path, cb) {
    return this.db.doc(path).onSnapshot((d) => cb(d.exists ? d.data() : null, d.metadata.fromCache), () => this.setStatus('offline'));
  }

  close() { this.release(); }
}

// ---------- WebSocket server ----------
export class SocketStore extends BaseStore {
  constructor(url) {
    super();
    this.url = url;
    this.kind = 'server';
    this.subs = new Map();
    this.nextId = 1;
    this.waiting = new Map();
    this.closed = false;
    this.connect();
  }

  connect() {
    if (this.closed) return;
    let ws;
    try { ws = new WebSocket(this.url); } catch { this.setStatus('offline'); this.reconnect(); return; }
    this.ws = ws;
    ws.onopen = () => {
      this.tries = 0;
      this.setStatus('online');
      for (const [id, s] of this.subs) ws.send(JSON.stringify({ ...s.msg, id }));
      this.outbox.flush();
    };
    ws.onmessage = (ev) => {
      let m;
      try { m = JSON.parse(ev.data); } catch { return; }
      if (m.t === 'snap') this.subs.get(m.id)?.cb(Array.isArray(m.docs) ? m.docs : [], false);
      else if (m.t === 'doc') this.subs.get(m.id)?.cb(m.data ?? null, false);
      else if (m.t === 'ack' || m.t === 'err') {
        const w = this.waiting.get(m.rid);
        if (w) { this.waiting.delete(m.rid); w(m.t === 'ack' ? { ok: true } : { ok: false, retry: false, error: { code: 'invalid_argument', message: m.msg } }); }
      }
    };
    ws.onclose = () => {
      this.setStatus('offline');
      for (const [, w] of this.waiting) w({ ok: false, retry: true });
      this.waiting.clear();
      this.reconnect();
    };
    ws.onerror = () => { /* onclose follows */ };
  }

  reconnect() {
    if (this.closed) return;
    this.tries = Math.min((this.tries || 0) + 1, 6);
    clearTimeout(this.rt);
    this.rt = setTimeout(() => this.connect(), 500 * 2 ** this.tries);
  }

  apply(op) {
    const ws = this.ws;
    if (!ws || ws.readyState !== 1) return Promise.resolve({ ok: false, retry: true });
    const rid = this.nextId++;
    return new Promise((resolve) => {
      this.waiting.set(rid, resolve);
      const t = { set: 'set', update: 'upd', delete: 'del' }[op.op];
      ws.send(JSON.stringify({ t, rid, path: op.path, data: op.data }));
      setTimeout(() => { if (this.waiting.has(rid)) { this.waiting.delete(rid); resolve({ ok: false, retry: true }); } }, 8000);
    });
  }

  addSub(msg, cb) {
    const id = this.nextId++;
    this.subs.set(id, { msg, cb });
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify({ ...msg, id }));
    return () => {
      this.subs.delete(id);
      if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify({ t: 'unsub', id }));
    };
  }

  watch(col, q, cb) { return this.addSub({ t: 'sub', col, where: q.where, orderBy: q.orderBy, limit: q.limit }, cb); }
  watchDoc(path, cb) { return this.addSub({ t: 'subdoc', path }, cb); }

  close() {
    this.closed = true;
    this.release();
    clearTimeout(this.rt);
    try { this.ws?.close(); } catch { /* ignore */ }
  }
}

// Find the online backend this copy of the game can use, if any.
// Resolves { kind, make() } or null.
// A Tessaburg server picked by address (the Android app has no page server
// of its own). Accepts host[:port], http(s):// or ws(s):// forms.
const SERVER_KEY = 'gridhaven-server';
export function savedServer() { try { return localStorage.getItem(SERVER_KEY) || ''; } catch { return ''; } }
export function saveServer(addr) { try { if (addr) localStorage.setItem(SERVER_KEY, addr); else localStorage.removeItem(SERVER_KEY); } catch { /* private mode */ } }

export function parseServer(input) {
  let t = String(input || '').trim();
  if (!t) return null;
  if (!/^[a-z]+:\/\//i.test(t)) t = (/^(localhost|\d+\.\d+\.\d+\.\d+)(:\d+)?(\/|$)/i.test(t) ? 'http://' : 'https://') + t;
  let u;
  try { u = new URL(t); } catch { return null; }
  const secure = u.protocol === 'https:' || u.protocol === 'wss:';
  if (!['http:', 'https:', 'ws:', 'wss:'].includes(u.protocol) || !u.hostname) return null;
  const host = u.host;
  return { label: `${secure ? 'https' : 'http'}://${host}`, http: `${secure ? 'https' : 'http'}://${host}`, ws: `${secure ? 'wss' : 'ws'}://${host}/ws` };
}

export function serverBackend(srv) {
  return { kind: 'server', remote: srv.label, make: () => new SocketStore(srv.ws) };
}

// Is a Tessaburg server answering at this address?
export function probeServer(srv, ms = 5000) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (!done) { done = true; resolve(v); } };
    fetch(`${srv.http}/api/health`, { cache: 'no-store', mode: 'cors' })
      .then((r) => (r.ok ? r.json() : null)).then((j) => finish(!!(j && j.ok))).catch(() => finish(false));
    setTimeout(() => finish(false), ms);
  });
}

export async function findBackend() {
  // the artifact runtime may attach window.claude a moment after the page starts
  for (let k = 0; k < 20 && !window.claude && location.protocol !== 'file:'; k++) await new Promise((r) => setTimeout(r, 100));
  if (window.claude && typeof window.claude.use === 'function') {
    try {
      const db = await Promise.race([window.claude.use('db'), new Promise((r) => setTimeout(() => r(null), 15000))]);
      if (db) return { kind: 'artifact', make: () => new ArtifactStore(db) };
    } catch { /* not available */ }
    return null;
  }
  const saved = parseServer(savedServer());
  if (saved) return serverBackend(saved); // the socket keeps retrying while offline
  if (location.protocol === 'http:' || location.protocol === 'https:') {
    const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
    const ok = await new Promise((resolve) => {
      let done = false;
      const finish = (v) => { if (!done) { done = true; resolve(v); } };
      fetch('/api/health', { cache: 'no-store' }).then((r) => finish(r.ok)).catch(() => finish(false));
      setTimeout(() => finish(false), 4000);
    });
    if (ok) return { kind: 'server', make: () => new SocketStore(url) };
  }
  return null;
}
