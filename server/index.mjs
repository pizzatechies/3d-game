// Tessaburg server: serves the built game and hosts online regions.
//
//   npm start            (builds dist/ first, then listens on $PORT or 8080)
//
// Regions are kept in a small JSON document store, shared over a WebSocket
// at /ws and saved to $DATA_FILE (default server/data.json). There are no
// accounts: anyone who knows a region code can join it, so treat codes like
// an invitation link.
import { createServer } from 'node:http';
import { readFile, writeFile, rename, stat } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const DIST = join(ROOT, 'dist');
const PORT = Number(process.env.PORT || 8080);
const DATA_FILE = resolve(process.env.DATA_FILE || join(ROOT, 'server', 'data.json'));

const LIMITS = {
  docBytes: 8 * 1024,
  docsPerRegion: 400,
  docsTotal: 50000,
  chatPerRegion: 60,
  subsPerSocket: 32,
  socketsPerIp: 24,
  msgsPer10s: 120,
  staleDays: 120,
};
const PATH_RE = /^regions\/([A-Z0-9]+(?:-[A-Z0-9]+)*)\/(cities|links|deals|mail|chat|state)\/([A-Za-z0-9~._:-]{1,80})$/;
const COL_RE = /^regions\/([A-Z0-9]+(?:-[A-Z0-9]+)*)\/(cities|links|deals|mail|chat|state)$/;

// ---------- document store ----------
const docs = new Map(); // path -> { data, at }
let dirty = false;

function load() {
  if (!existsSync(DATA_FILE)) return;
  try {
    const raw = JSON.parse(readFileSync(DATA_FILE, 'utf8'));
    const old = Date.now() - LIMITS.staleDays * 86400e3;
    for (const [p, d] of Object.entries(raw.docs || {})) if (PATH_RE.test(p) && d && d.at > old) docs.set(p, d);
    console.log(`Loaded ${docs.size} region documents`);
  } catch (e) {
    console.warn('Could not read the data file, starting empty:', e.message);
  }
}

async function persist() {
  if (!dirty) return;
  dirty = false;
  const tmp = `${DATA_FILE}.tmp`;
  try {
    await writeFile(tmp, JSON.stringify({ v: 1, docs: Object.fromEntries(docs) }));
    await rename(tmp, DATA_FILE);
  } catch (e) {
    dirty = true;
    console.warn('Could not save region data:', e.message);
  }
}

const colOf = (path) => path.slice(0, path.lastIndexOf('/'));
const regionOf = (path) => path.split('/')[1];
const countRegion = (code) => { let n = 0; const pre = `regions/${code}/`; for (const p of docs.keys()) if (p.startsWith(pre)) n++; return n; };

function pruneChat(code) {
  const pre = `regions/${code}/chat/`;
  const chat = [...docs.entries()].filter(([p]) => p.startsWith(pre)).sort((a, b) => a[1].at - b[1].at);
  const extra = chat.length - LIMITS.chatPerRegion;
  for (let k = 0; k < extra; k++) { docs.delete(chat[k][0]); changed(chat[k][0]); }
}

function write(op, path, data) {
  const m = PATH_RE.exec(path || '');
  if (!m) return 'bad path';
  if (op !== 'del') {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return 'body must be an object';
    if (Buffer.byteLength(JSON.stringify(data)) > LIMITS.docBytes) return 'document too large';
  }
  const exists = docs.has(path);
  if (op === 'set' || op === 'upd') {
    if (!exists && (countRegion(m[1]) >= LIMITS.docsPerRegion || docs.size >= LIMITS.docsTotal)) return 'region is full';
    if (op === 'upd' && !exists) return 'no such document';
    const next = op === 'upd' ? { ...docs.get(path).data, ...data } : data;
    docs.set(path, { data: next, at: Date.now() });
    if (m[2] === 'chat') pruneChat(m[1]);
  } else docs.delete(path);
  dirty = true;
  changed(path);
  return null;
}

// ---------- queries ----------
function runQuery(q) {
  const pre = `${q.col}/`;
  let list = [];
  for (const [p, d] of docs) {
    if (!p.startsWith(pre) || p.indexOf('/', pre.length) !== -1) continue;
    list.push({ id: p.slice(pre.length), data: d.data });
  }
  if (Array.isArray(q.where) && q.where[1] === '==') list = list.filter((d) => d.data[q.where[0]] === q.where[2]);
  if (Array.isArray(q.orderBy)) {
    const [f, dir] = q.orderBy;
    const s = dir === 'desc' ? -1 : 1;
    list.sort((a, b) => ((a.data[f] ?? Infinity) > (b.data[f] ?? Infinity) ? s : -s));
  } else list.sort((a, b) => (a.id < b.id ? -1 : 1));
  if (q.limit) list = list.slice(0, Math.max(1, Math.min(200, q.limit | 0)));
  return list;
}

// ---------- sockets ----------
const sockets = new Set();
const perIp = new Map();

function send(ws, msg) { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); }

function changed(path) {
  const col = colOf(path);
  for (const ws of sockets) {
    for (const [id, s] of ws.subs) {
      if (s.t === 'sub' && s.col === col) s.pending = true;
      else if (s.t === 'subdoc' && s.path === path) s.pending = true;
      if (s.pending && !ws.flushQueued) {
        ws.flushQueued = true;
        setImmediate(() => flushSubs(ws));
      }
      void id;
    }
  }
}

function flushSubs(ws) {
  ws.flushQueued = false;
  for (const [id, s] of ws.subs) {
    if (!s.pending) continue;
    s.pending = false;
    if (s.t === 'sub') send(ws, { t: 'snap', id, docs: runQuery(s) });
    else send(ws, { t: 'doc', id, data: docs.get(s.path)?.data ?? null });
  }
}

function onMessage(ws, raw) {
  const now = Date.now();
  if (now - ws.windowStart > 10000) { ws.windowStart = now; ws.count = 0; }
  if (++ws.count > LIMITS.msgsPer10s) { send(ws, { t: 'err', rid: null, msg: 'slow down' }); return; }
  if (raw.length > LIMITS.docBytes + 1024) return;
  let m;
  try { m = JSON.parse(raw); } catch { return; }
  if (!m || typeof m !== 'object') return;
  if (m.t === 'sub') {
    if (!COL_RE.test(m.col || '') || ws.subs.size >= LIMITS.subsPerSocket) return send(ws, { t: 'snap', id: m.id, docs: [] });
    const s = { t: 'sub', col: m.col, where: m.where, orderBy: m.orderBy, limit: m.limit };
    ws.subs.set(m.id, s);
    send(ws, { t: 'snap', id: m.id, docs: runQuery(s) });
  } else if (m.t === 'subdoc') {
    if (!PATH_RE.test(m.path || '') || ws.subs.size >= LIMITS.subsPerSocket) return send(ws, { t: 'doc', id: m.id, data: null });
    ws.subs.set(m.id, { t: 'subdoc', path: m.path });
    send(ws, { t: 'doc', id: m.id, data: docs.get(m.path)?.data ?? null });
  } else if (m.t === 'unsub') {
    ws.subs.delete(m.id);
  } else if (m.t === 'set' || m.t === 'upd' || m.t === 'del') {
    const err = write(m.t, m.path, m.data);
    send(ws, err ? { t: 'err', rid: m.rid, msg: err } : { t: 'ack', rid: m.rid });
  }
}

// ---------- http ----------
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png',
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/api/health') {
    // the Android app and other copies of the game check the server from their own origin
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*' });
    res.end(JSON.stringify({ ok: true, regions: new Set([...docs.keys()].map(regionOf)).size }));
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
  let rel = decodeURIComponent(url.pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = normalize(join(DIST, rel));
  if (!file.startsWith(DIST)) { res.writeHead(403); res.end(); return; }
  try {
    const st = await stat(file);
    if (!st.isFile()) throw new Error('not a file');
    const body = await readFile(file);
    const type = TYPES[extname(file)] || 'application/octet-stream';
    const fresh = /\.(html|js|webmanifest)$/.test(file);
    res.writeHead(200, {
      'content-type': type,
      'cache-control': fresh ? 'no-cache' : 'public, max-age=86400',
      'x-content-type-options': 'nosniff',
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('Not found');
  }
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: LIMITS.docBytes + 2048 });
wss.on('connection', (ws, req) => {
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '?';
  const n = (perIp.get(ip) || 0) + 1;
  if (n > LIMITS.socketsPerIp) { ws.close(1013, 'too many connections'); return; }
  perIp.set(ip, n);
  ws.subs = new Map();
  ws.windowStart = Date.now();
  ws.count = 0;
  ws.alive = true;
  sockets.add(ws);
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', (data) => onMessage(ws, data.toString()));
  ws.on('close', () => {
    sockets.delete(ws);
    const left = (perIp.get(ip) || 1) - 1;
    if (left > 0) perIp.set(ip, left); else perIp.delete(ip);
  });
});

// drop dead connections
setInterval(() => {
  for (const ws of sockets) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    try { ws.ping(); } catch { /* closed */ }
  }
}, 30000).unref();
setInterval(persist, 5000).unref();

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { await persist(); process.exit(0); });

load();
if (!existsSync(join(DIST, 'index.html'))) console.warn('dist/index.html is missing: run `npm run build` first.');
server.listen(PORT, () => console.log(`Tessaburg server on http://localhost:${PORT}`));
