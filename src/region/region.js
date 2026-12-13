// The region: neighbouring cities you can link to by highway, trade power
// with, send gifts to, chat with and compete against for Governor.
//
// Solo (offline) regions are filled with computer-run towns. Online regions
// are shared through a region code: every city in one is another player's,
// kept in a shared store, and the game keeps working on its last copy (and
// queues its writes) whenever the connection drops.
import { personName, townName, regionCode, randomId, cleanCode } from '../names.js';
import { mulberry32 } from '../rng.js';
import { MONTHS } from '../config.js';

export const HIGHWAY_COST = 1500;
export const HIGHWAY_UPKEEP = 25;
export const MW_PRICE = 0.5; // $ per MW per month
export const MAX_GIFT = 5000;
const PUBLISH_MS = 20000;
const FRESH_MS = 2 * 60 * 1000;
const MILESTONES = [1000, 2500, 5000, 10000, 20000, 40000];
const OFFICES = ['mayor', 'governor', 'president'];

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const str = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, n) : '');
const num = (v, a, b) => (Number.isFinite(+v) ? clamp(+v, a, b) : 0);
const idOk = (v) => typeof v === 'string' && /^[a-z0-9-]{1,40}$/i.test(v);
const linkId = (a, b) => [a, b].sort().join('~');

// Turn a city document from the shared store into safe, bounded values.
export function cleanCity(id, d) {
  return {
    id,
    name: str(d.name, 24) || 'Unnamed',
    mayor: str(d.mayor, 24) || 'Someone',
    office: OFFICES.includes(d.office) ? d.office : 'mayor',
    pop: Math.round(num(d.pop, 0, 1e7)),
    jobs: Math.round(num(d.jobs, 0, 1e7)),
    approval: Math.round(num(d.approval, 0, 100)),
    power: Math.round(num(d.power, -1e6, 1e6)),
    openJobs: Math.round(num(d.openJobs, 0, 1e7)),
    unemployed: Math.round(num(d.unemployed, 0, 1e7)),
    running: d.running === 'governor' ? 'governor' : null,
    score: num(d.score, 0, 10000),
    endorse: idOk(d.endorse) ? d.endorse : null,
    year: Math.round(num(d.year, 1, 1e5)),
    month: Math.round(num(d.month, 0, 11)),
    updatedAt: num(d.updatedAt, 0, 1e15),
    ai: false,
  };
}

function cleanDeal(id, d) {
  if (!idOk(d.from) || !idOk(d.to) || !idOk(d.by)) return null;
  return {
    id, from: d.from, to: d.to, by: d.by,
    mw: Math.round(num(d.mw, 0, 5000)),
    price: Math.round(num(d.price, 0, 5000)),
    status: d.status === 'active' ? 'active' : 'offer',
    at: num(d.at, 0, 1e15),
  };
}

export class Region {
  constructor({ world, toast, sound }) {
    this.toast = toast || (() => {});
    this.sound = sound;
    this.backend = null; // { kind, make }
    this.backendKnown = false;
    this.store = null;
    this.unsubs = [];
    this.status = 'solo';
    this.listeners = new Set();
    this.politics = null;
    this.lastPublish = 0;
    this.lastSent = '';
    this.live = { cities: new Map(), links: [], deals: [], chat: [], governor: null, govLoaded: false };
    this.attach(world);
  }

  on(cb) { this.listeners.add(cb); }
  changed(what = 'data') { for (const f of this.listeners) f(what); }

  // ---------- setup ----------
  attach(world) {
    this.close();
    this.w = world;
    if (!world.region || typeof world.region !== 'object') world.region = {};
    const r = world.region;
    this.r = r;
    if (!idOk(r.id)) r.id = randomId();
    r.mode = r.mode === 'online' && r.code ? 'online' : 'solo';
    r.links = Array.isArray(r.links) ? r.links.filter(idOk) : [];
    r.deals = Array.isArray(r.deals) ? r.deals : [];
    r.news = Array.isArray(r.news) ? r.news.slice(-30) : [];
    r.seenMail = Array.isArray(r.seenMail) ? r.seenMail.slice(-60) : [];
    r.built = Array.isArray(r.built) ? r.built.filter(idOk) : [];
    r.endorse = idOk(r.endorse) ? r.endorse : null;
    if (!Array.isArray(r.ai) || !r.ai.length) this.seedAI();
    if (r.aiGovernor === undefined) r.aiGovernor = this.strongestAI()?.id || null;
    this.live = { cities: new Map(), links: [], deals: [], chat: [], governor: null, govLoaded: false };
    if (r.mode === 'online') {
      this.loadCache();
      this.status = 'connecting';
      if (this.backend) this.connect();
      else if (this.backendKnown) this.status = 'offline';
    } else this.status = 'solo';
    this.recompute();
    this.changed('mode');
  }

  setBackend(b) {
    this.backend = b;
    this.backendKnown = true;
    if (this.r.mode === 'online' && !this.store) {
      if (b) this.connect(); else { this.status = 'offline'; this.changed('status'); }
    }
    this.changed('backend');
  }

  get me() { return this.r.id; }
  get mode() { return this.r.mode; }
  get code() { return this.r.code || null; }
  get canGoOnline() { return !!this.backend; }

  seedAI() {
    const rand = mulberry32((this.w.seed ^ 0x5bd1e995) >>> 0);
    const used = new Set([this.w.name]);
    this.w.region.ai = [0, 1, 2, 3].map((k) => {
      let name = townName(rand);
      while (used.has(name)) name = townName(rand);
      used.add(name);
      const pop = Math.round(300 + rand() * 2200 * (k + 1) * 0.6);
      return {
        id: `ai-${k + 1}`, name, mayor: personName(rand), pop,
        growth: 0.006 + rand() * 0.012, approval: Math.round(45 + rand() * 25),
        cap: Math.round(pop * 0.33 * (0.8 + rand() * 0.7) / 90) * 90 + 180,
        jobsRatio: 0.8 + rand() * 0.45, friend: 0, gaveAt: -99, milestone: 0,
        limit: Math.round(6000 + rand() * 22000 * (k + 1) * 0.5),
      };
    });
  }

  strongestAI() {
    let best = null;
    for (const t of this.r.ai) if (!best || this.aiScore(t) > this.aiScore(best)) best = t;
    return best;
  }

  aiScore(t) { return Math.sqrt(t.pop) * (t.approval / 50) + (this.r.aiGovernor === t.id ? 6 : 0); }

  // ---------- online ----------
  path(col, id) { return `regions/${this.r.code}/${col}${id ? `/${id}` : ''}`; }

  connect() {
    if (!this.backend || this.r.mode !== 'online') return;
    this.close();
    this.store = this.backend.make();
    this.status = this.store.status;
    this.store.onStatus((s) => { this.status = s; this.changed('status'); });
    const me = this.me;
    this.unsubs.push(this.store.watch(this.path('cities'), {}, (docs, cached) => {
      const m = new Map();
      for (const d of docs) if (d.id !== me && idOk(d.id)) m.set(d.id, cleanCity(d.id, d.data));
      this.live.cities = m;
      if (!cached) this.saveCache();
      this.recompute();
      this.changed('cities');
    }));
    this.unsubs.push(this.store.watch(this.path('links'), {}, (docs) => {
      this.live.links = docs.map((d) => ({ id: d.id, a: d.data.a, b: d.data.b, by: d.data.by })).filter((l) => idOk(l.a) && idOk(l.b) && l.id === linkId(l.a, l.b));
      this.recompute();
      this.changed('links');
    }));
    this.unsubs.push(this.store.watch(this.path('deals'), {}, (docs) => {
      const before = new Set(this.live.deals.map((d) => `${d.id}:${d.status}`));
      this.live.deals = docs.map((d) => cleanDeal(d.id, d.data)).filter((d) => d && (d.from === me || d.to === me));
      for (const d of this.live.deals) {
        if (before.has(`${d.id}:${d.status}`) || d.by === me || !this.ready) continue;
        const other = this.cityName(d.from === me ? d.to : d.from);
        if (d.status === 'offer') this.toast(`${other} ${d.from === me ? 'wants to buy' : 'offers to sell'} ${d.mw} MW for $${d.price}/mo. Open Region to answer.`, 'info', 6000, 'deal');
      }
      this.recompute();
      this.changed('deals');
    }));
    this.unsubs.push(this.store.watch(this.path('mail'), { where: ['to', '==', me] }, (docs) => this.receiveMail(docs)));
    this.unsubs.push(this.store.watch(this.path('chat'), { orderBy: ['at', 'desc'], limit: 30 }, (docs) => {
      const seen = new Set(this.live.chat.map((c) => c.id));
      this.live.chat = docs.map((d) => ({ id: d.id, from: idOk(d.data.from) ? d.data.from : '', name: str(d.data.name, 24), mayor: str(d.data.mayor, 24), text: str(d.data.text, 160), at: num(d.data.at, 0, 1e15) }))
        .filter((c) => c.text).sort((a, b) => a.at - b.at);
      const fresh = this.live.chat.filter((c) => !seen.has(c.id) && c.from !== me);
      if (this.ready && fresh.length) this.changed('chat-new');
      this.changed('chat');
    }));
    this.unsubs.push(this.store.watchDoc(this.path('state', 'governor'), (d, cached) => {
      this.live.governor = d && (idOk(d.cityId) || d.cityId === null) ? {
        cityId: d.cityId || null, city: str(d.city, 24), mayor: str(d.mayor, 24),
        policy: ['roads', 'green', 'industry', 'tourism'].includes(d.policy) ? d.policy : null,
      } : null;
      if (!cached) this.live.govLoaded = true;
      this.reconcileGovernor();
      this.politics?.refreshPerks();
      this.changed('governor');
    }));
    setTimeout(() => { this.ready = true; }, 3000);
    this.publish(true);
    this.changed('status');
  }

  close() {
    for (const u of this.unsubs) { try { u(); } catch { /* ignore */ } }
    this.unsubs = [];
    this.store?.close?.();
    this.store = null;
    this.ready = false;
  }

  saveCache() {
    this.r.cache = { cities: [...this.live.cities.values()].slice(0, 12), links: this.live.links, deals: this.live.deals, governor: this.live.governor };
  }

  loadCache() {
    const c = this.r.cache || {};
    this.live.cities = new Map((c.cities || []).filter((x) => x && idOk(x.id)).map((x) => [x.id, cleanCity(x.id, x)]));
    this.live.links = Array.isArray(c.links) ? c.links : [];
    this.live.deals = (c.deals || []).map((d) => d && cleanDeal(d.id, d)).filter(Boolean);
    this.live.governor = c.governor || null;
  }

  createOnline() {
    if (!this.backend) return false;
    this.leaveCurrent();
    this.r.code = regionCode();
    this.r.mode = 'online';
    this.r.cache = null;
    this.live = { cities: new Map(), links: [], deals: [], chat: [], governor: null, govLoaded: false };
    this.news(`You founded the region ${this.r.code}.`);
    this.connect();
    this.recompute();
    this.changed('mode');
    return this.r.code;
  }

  join(code) {
    const c = cleanCode(code);
    if (!this.backend || !/^[A-Z0-9]+(-[A-Z0-9]+)*$/.test(c) || c.length < 4) return false;
    this.leaveCurrent();
    this.r.code = c;
    this.r.mode = 'online';
    this.r.cache = null;
    this.live = { cities: new Map(), links: [], deals: [], chat: [], governor: null, govLoaded: false };
    this.news(`You joined the region ${c}.`);
    this.connect();
    this.recompute();
    this.changed('mode');
    return true;
  }

  leaveCurrent() {
    const r = this.r;
    if (r.mode === 'online' && this.store) {
      const me = this.me;
      this.store.del(this.path('cities', me));
      for (const l of this.live.links) if (l.a === me || l.b === me) this.store.del(this.path('links', l.id));
      for (const d of this.live.deals) this.store.del(this.path('deals', d.id));
      if (this.live.governor?.cityId === me) this.store.set(this.path('state', 'governor'), { cityId: null, city: '', mayor: '', policy: null, at: Date.now() });
    }
    this.close();
    r.built = r.built.filter((id) => id.startsWith('ai-'));
  }

  leave() {
    this.leaveCurrent();
    const r = this.r;
    if (this.politics?.office === 'governor') this.politics.setOffice('mayor', 'Left the region and gave up the governorship');
    r.mode = 'solo';
    r.code = null;
    r.cache = null;
    this.status = 'solo';
    this.live = { cities: new Map(), links: [], deals: [], chat: [], governor: null, govLoaded: false };
    this.recompute();
    this.changed('mode');
  }

  // Send this city's numbers to the region (rate-limited, only on change).
  publish(force = false) {
    if (this.r.mode !== 'online' || !this.store) return;
    const now = Date.now();
    if (!force && now - this.lastPublish < PUBLISH_MS) return;
    const w = this.w, s = w.stats, p = w.politics;
    const workers = Math.round(s.pop * 0.5);
    const doc = {
      name: w.name, mayor: w.mayor, office: p?.office || 'mayor',
      pop: s.pop, jobs: s.jobs, approval: Math.round(p?.approval ?? 50),
      power: (s.powerOwn ?? s.powerCap) - s.powerUse,
      openJobs: Math.max(0, s.jobs - workers), unemployed: Math.max(0, workers - s.jobs),
      running: p && (p.running || p.campaign?.type === 'race') && this.politics?.nextOffice() === 'governor' ? 'governor' : null,
      score: Math.round((this.politics?.myScore('governor') || 0) * 10) / 10,
      endorse: this.r.endorse, year: w.year, month: w.month,
    };
    const key = JSON.stringify(doc);
    if (key === this.lastSent && now - this.lastPublish < 5 * 60 * 1000) return;
    this.lastSent = key;
    this.lastPublish = now;
    this.store.set(this.path('cities', this.me), { ...doc, updatedAt: now, v: 1 });
  }

  receiveMail(docs) {
    const r = this.r;
    for (const d of docs) {
      const m = d.data;
      if (m.to !== this.me) continue;
      if (!r.seenMail.includes(d.id)) {
        r.seenMail.push(d.id);
        if (r.seenMail.length > 60) r.seenMail.shift();
        const amount = Math.round(num(m.amount, 0, MAX_GIFT));
        const from = str(m.fromName, 24) || 'A neighbour';
        if (amount > 0) {
          this.w.funds += amount;
          this.toast(`${from} sent you a gift of $${amount.toLocaleString()}!`, 'good', 6000);
          this.sound?.play('rank');
          this.news(`${from} sent a gift of $${amount.toLocaleString()}.`);
        }
      }
      this.store?.del(this.path('mail', d.id));
    }
  }

  reconcileGovernor() {
    const g = this.live.governor, pol = this.politics;
    if (!pol || this.r.mode !== 'online' || !this.live.govLoaded || (this.store && this.store.pending())) return;
    const me = this.me;
    if (g && g.cityId === me && pol.office === 'mayor') pol.setOffice('governor', 'Named Governor of the region');
    else if (pol.office === 'governor' && g && g.cityId && g.cityId !== me) pol.setOffice('mayor', `${g.mayor || 'A rival'} of ${g.city || 'another city'} became Governor`);
    else if (pol.office === 'governor' && (!g || !g.cityId)) this.writeGovernor(me);
  }

  writeGovernor(cityId, rival) {
    if (!this.store) return;
    const w = this.w;
    const doc = cityId === this.me
      ? { cityId, city: w.name, mayor: w.mayor, policy: w.politics?.policy || null, at: Date.now() }
      : { cityId: cityId || null, city: rival?.from || '', mayor: rival?.name || '', policy: null, at: Date.now() };
    this.live.governor = { cityId: doc.cityId, city: doc.city, mayor: doc.mayor, policy: doc.policy };
    this.store.set(this.path('state', 'governor'), doc);
  }

  // ---------- views of the region ----------
  neighbours() {
    if (this.r.mode === 'solo') {
      return this.r.ai.map((t) => {
        const use = Math.round(t.pop * 0.33);
        const workers = t.pop * 0.5, jobs = Math.round(workers * t.jobsRatio);
        return {
          id: t.id, name: t.name, mayor: t.mayor, ai: true, online: false,
          office: this.r.aiGovernor === t.id ? 'governor' : 'mayor',
          pop: t.pop, jobs, approval: t.approval, power: t.cap - use - this.aiSold(t.id) + this.aiBought(t.id),
          openJobs: Math.max(0, Math.round(jobs - workers)), unemployed: Math.max(0, Math.round(workers - jobs)),
          endorse: t.friend >= 2 ? this.me : null, friend: t.friend,
        };
      });
    }
    const now = Date.now();
    return [...this.live.cities.values()]
      .map((c) => ({ ...c, online: now - c.updatedAt < FRESH_MS }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  city(id) { return this.neighbours().find((c) => c.id === id) || null; }
  cityName(id) { return this.city(id)?.name || 'A neighbour'; }

  links() {
    if (this.r.mode === 'solo') return this.r.links.slice();
    const me = this.me;
    return this.live.links.filter((l) => l.a === me || l.b === me).map((l) => (l.a === me ? l.b : l.a));
  }

  isLinked(id) { return this.links().includes(id); }
  linkCount() { return this.links().filter((id) => this.city(id)).length; }

  deals() { return this.r.mode === 'solo' ? this.r.deals : this.live.deals; }

  endorsements() {
    const me = this.me;
    return this.neighbours().filter((c) => c.endorse === me).length;
  }

  governor() {
    if (this.politics?.office === 'governor') return { me: true, mayor: this.w.mayor, city: this.w.name };
    if (this.r.mode === 'solo') {
      const t = this.r.ai.find((x) => x.id === this.r.aiGovernor);
      return t ? { me: false, mayor: t.mayor, city: t.name } : null;
    }
    const g = this.live.governor;
    return g && g.cityId ? { me: g.cityId === this.me, mayor: g.mayor, city: g.city } : null;
  }

  // Candidates the player runs against (used by Politics).
  candidates(office) {
    if (office !== 'governor') return [];
    if (this.r.mode === 'solo') return this.r.ai.map((t) => ({ id: t.id, name: t.name, mayor: t.mayor, score: this.aiScore(t) }));
    const g = this.live.governor;
    return this.neighbours().filter((c) => c.running === 'governor' || (g && g.cityId === c.id))
      .map((c) => ({ id: c.id, name: c.name, mayor: c.mayor, score: c.score + (g && g.cityId === c.id ? 6 : 0) }));
  }

  governorPolicy() {
    if (this.r.mode !== 'online') return undefined;
    const g = this.live.governor;
    if (this.politics?.office === 'governor') return this.w.politics.policy || null;
    return g && g.cityId ? g.policy : undefined;
  }

  onOfficeChange(office, prev, rival) {
    const r = this.r;
    if (r.mode === 'solo') {
      if (office === 'governor') { r.aiGovernor = null; this.news(`${this.w.mayor} of ${this.w.name} is the new Governor.`); }
      if (prev === 'governor' && office === 'mayor') r.aiGovernor = rival?.id && rival.id.startsWith('ai-') ? rival.id : this.strongestAI()?.id || null;
      if (prev === 'governor' && office === 'president') r.aiGovernor = this.strongestAI()?.id || null;
    } else if (this.store) {
      if (office === 'governor') this.writeGovernor(this.me);
      else if (prev === 'governor') this.writeGovernor(rival?.id && idOk(rival.id) && !rival.id.startsWith('ai-') ? rival.id : null, rival);
    }
    this.publish(true);
    this.changed('governor');
  }

  onPolicy(key) {
    if (this.r.mode === 'online' && this.politics?.office === 'governor') this.writeGovernor(this.me);
    this.changed('governor');
    void key;
  }

  // ---------- actions ----------
  connectHighway(id) {
    const w = this.w;
    const c = this.city(id);
    if (!c || this.isLinked(id)) return { ok: false, msg: 'Already connected.' };
    if (w.funds < HIGHWAY_COST) return { ok: false, msg: `A highway costs $${HIGHWAY_COST.toLocaleString()}.` };
    w.funds -= HIGHWAY_COST;
    this.r.built.push(id);
    if (this.r.mode === 'solo') {
      this.r.links.push(id);
      const t = this.r.ai.find((x) => x.id === id);
      if (t) t.friend += 1;
    } else if (this.store) {
      const lid = linkId(this.me, id);
      const doc = { a: this.me, b: id, by: this.me, at: Date.now() };
      this.live.links.push({ id: lid, ...doc });
      this.store.set(this.path('links', lid), doc);
    }
    this.news(`A highway now links ${w.name} and ${c.name}.`);
    this.recompute();
    this.changed('links');
    return { ok: true, msg: `Highway to ${c.name} opened.` };
  }

  removeHighway(id) {
    this.r.built = this.r.built.filter((x) => x !== id);
    for (const d of this.deals().slice()) if (d.from === id || d.to === id) this.endDeal(d.id, true);
    if (this.r.mode === 'solo') this.r.links = this.r.links.filter((x) => x !== id);
    else if (this.store) {
      const lid = linkId(this.me, id);
      this.live.links = this.live.links.filter((l) => l.id !== lid);
      this.store.del(this.path('links', lid));
    }
    this.recompute();
    this.changed('links');
  }

  // kind: 'sell' (we supply power) or 'buy'
  proposeDeal(id, kind, mw) {
    const me = this.me;
    const c = this.city(id);
    if (!c || !this.isLinked(id)) return { ok: false, msg: 'Connect a highway first.' };
    mw = Math.round(clamp(mw, 50, 2000));
    const deal = { id: randomId(), from: kind === 'sell' ? me : id, to: kind === 'sell' ? id : me, by: me, mw, price: Math.round(mw * MW_PRICE), status: 'offer', at: Date.now(), month: this.monthIndex() };
    if (this.r.mode === 'solo') {
      const t = this.r.ai.find((x) => x.id === id);
      const spare = c.power;
      if (kind === 'buy' && spare < mw) return { ok: false, msg: `${c.name} only has ${Math.max(0, spare)} MW to spare.` };
      if (kind === 'sell' && spare > -20) return { ok: false, msg: `${c.name} has enough power right now.` };
      deal.status = 'active';
      this.r.deals.push(deal);
      if (t) t.friend += 0.5;
      this.news(kind === 'sell' ? `${this.w.name} now sells ${mw} MW to ${c.name}.` : `${c.name} now sells ${mw} MW to ${this.w.name}.`);
      this.recompute();
      this.changed('deals');
      return { ok: true, msg: `${c.name} agreed: ${mw} MW for $${deal.price} a month.` };
    }
    if (!this.store) return { ok: false, msg: 'Not connected.' };
    const { month, ...doc } = deal;
    void month;
    this.live.deals.push(deal);
    this.store.set(this.path('deals', deal.id), doc);
    this.changed('deals');
    return { ok: true, msg: `Offer sent to ${c.name}.` };
  }

  acceptDeal(dealId) {
    const d = this.deals().find((x) => x.id === dealId);
    if (!d || d.status !== 'offer' || d.by === this.me) return;
    d.status = 'active';
    if (this.r.mode === 'online' && this.store) {
      const { month, ...doc } = d;
      void month;
      this.store.set(this.path('deals', d.id), doc);
    } else {
      const t = this.r.ai.find((x) => x.id === d.by);
      if (t) t.friend += 0.5;
    }
    this.news(`Power deal agreed: ${d.mw} MW for $${d.price}/mo.`);
    this.recompute();
    this.changed('deals');
  }

  endDeal(dealId, quiet = false) {
    const list = this.deals();
    const d = list.find((x) => x.id === dealId);
    if (!d) return;
    if (this.r.mode === 'solo') this.r.deals = this.r.deals.filter((x) => x.id !== dealId);
    else {
      this.live.deals = this.live.deals.filter((x) => x.id !== dealId);
      this.store?.del(this.path('deals', dealId));
    }
    if (!quiet) this.news(d.status === 'active' ? `A ${d.mw} MW power deal ended.` : 'A power offer was turned down.');
    this.recompute();
    this.changed('deals');
  }

  gift(id, amount) {
    const w = this.w;
    const c = this.city(id);
    amount = Math.round(clamp(amount, 0, MAX_GIFT));
    if (!c || !amount) return { ok: false, msg: 'Nobody to send to.' };
    if (w.funds < amount) return { ok: false, msg: 'Not enough money.' };
    w.funds -= amount;
    if (this.r.mode === 'solo') {
      const t = this.r.ai.find((x) => x.id === id);
      if (t) t.friend += amount / 1000;
      this.news(`${w.name} sent $${amount.toLocaleString()} to ${c.name}.`);
      this.changed('data');
      return { ok: true, msg: t && t.friend >= 2 ? `${c.name} thanks you, and will back you for Governor.` : `${c.name} thanks you for the gift.` };
    }
    this.store?.set(this.path('mail', randomId()), { to: id, from: this.me, fromName: w.name, mayor: w.mayor, amount, at: Date.now() });
    this.news(`${w.name} sent $${amount.toLocaleString()} to ${c.name}.`);
    return { ok: true, msg: `Sent $${amount.toLocaleString()} to ${c.name}.` };
  }

  endorse(id) {
    this.r.endorse = this.r.endorse === id ? null : id;
    this.publish(true);
    this.changed('data');
  }

  say(text) {
    text = str(text, 160);
    if (!text || this.r.mode !== 'online' || !this.store) return false;
    const id = `${Date.now().toString(36)}-${randomId().slice(0, 5)}`;
    const msg = { from: this.me, name: this.w.name, mayor: this.w.mayor, text, at: Date.now() };
    this.live.chat.push({ id, ...msg });
    this.store.set(this.path('chat', id), msg);
    // keep at most a dozen of our own messages in the shared chat
    const mine = this.live.chat.filter((c) => c.from === this.me);
    for (const c of mine.slice(0, Math.max(0, mine.length - 12))) this.store.del(this.path('chat', c.id));
    this.changed('chat');
    return true;
  }

  news(text) {
    const w = this.w;
    this.r.news.push({ when: `${MONTHS[w.month]} Y${w.year}`, text: str(text, 200) });
    if (this.r.news.length > 30) this.r.news.shift();
  }

  monthIndex() { return this.w.year * 12 + this.w.month; }

  // ---------- monthly ----------
  monthly() {
    if (this.r.mode === 'solo') this.stepAI();
    else {
      // drop offers nobody answered for a long time
      const old = Date.now() - 20 * 60 * 1000;
      for (const d of this.live.deals.slice()) if (d.status === 'offer' && d.by === this.me && d.at < old) this.endDeal(d.id, true);
    }
    this.recompute();
    this.publish();
    this.changed('month');
  }

  aiSold(id) { return this.r.deals.filter((d) => d.status === 'active' && d.from === id).reduce((a, d) => a + d.mw, 0); }
  aiBought(id) { return this.r.deals.filter((d) => d.status === 'active' && d.to === id).reduce((a, d) => a + d.mw, 0); }

  stepAI() {
    const r = this.r, w = this.w, s = w.stats, rand = Math.random;
    const now = this.monthIndex();
    for (const t of r.ai) {
      if (!t.limit) t.limit = 15000;
      const room = Math.max(0.05, 1 - t.pop / t.limit);
      t.pop = Math.round(t.pop * (1 + t.growth * room * (0.3 + rand() * 1.3)) + rand() * 5);
      t.growth = clamp(t.growth + (rand() - 0.5) * 0.002, 0.002, 0.016);
      if (t.pop > t.limit * 0.9 && rand() < 0.02) t.limit = Math.round(t.limit * 1.25); // a new district opens
      t.approval = Math.round(clamp(t.approval + (rand() - 0.5) * 5, 35, 82));
      t.jobsRatio = clamp(t.jobsRatio + (rand() - 0.5) * 0.04, 0.75, 1.3);
      const use = Math.round(t.pop * 0.33);
      if (t.cap < use * 1.02 && rand() < 0.3) t.cap += Math.max(270, Math.round((use - t.cap) * 0.6 / 90) * 90) + Math.floor(rand() * 3) * 180;
      const ms = MILESTONES.filter((m) => t.pop >= m).length;
      if (ms > (t.milestone || 0)) { t.milestone = ms; this.news(`${t.name} reached ${MILESTONES[ms - 1].toLocaleString()} people.`); }
      // friendship grows a little with each month of trade
      if (r.deals.some((d) => d.status === 'active' && (d.from === t.id || d.to === t.id))) t.friend += 0.08;
    }
    // offers from linked towns
    const mySpare = (s.powerOwn ?? s.powerCap) - s.powerUse;
    for (const id of r.links) {
      const t = r.ai.find((x) => x.id === id);
      if (!t || r.deals.some((d) => d.from === id || d.to === id) || rand() > 0.35) continue;
      const c = this.city(id);
      if (s.powerUse > s.powerCap && c.power >= 100) {
        const mw = Math.min(600, Math.floor(c.power / 100) * 100, Math.ceil((s.powerUse - s.powerCap + 30) / 100) * 100);
        if (mw >= 100) this.offerFromAI(t, { from: id, to: this.me, mw, price: Math.round(mw * 0.6) });
      } else if (c.power < 0 && mySpare >= 200) {
        const mw = Math.min(500, Math.floor(mySpare / 100) * 100, Math.ceil(-c.power / 100) * 100);
        if (mw >= 100) this.offerFromAI(t, { from: this.me, to: id, mw, price: Math.round(mw * 0.55) });
      }
    }
    // relief money for a friendly mayor in trouble
    if (w.funds < 0) {
      const t = r.ai.find((x) => r.links.includes(x.id) && x.friend >= 1.5 && now - x.gaveAt >= 12);
      if (t && rand() < 0.3) {
        t.gaveAt = now;
        w.funds += 1000;
        this.toast(`${t.mayor} of ${t.name} sent $1,000 to help with your debts.`, 'good', 6000);
        this.news(`${t.name} sent $1,000 in relief.`);
      }
    }
    // stale offers expire
    r.deals = r.deals.filter((d) => d.status === 'active' || now - (d.month ?? now) < 4);
    if (r.aiGovernor && !r.ai.some((t) => t.id === r.aiGovernor)) r.aiGovernor = this.strongestAI()?.id || null;
  }

  offerFromAI(t, d) {
    const deal = { id: randomId(), ...d, by: t.id, status: 'offer', at: Date.now(), month: this.monthIndex() };
    this.r.deals.push(deal);
    const verb = d.from === t.id ? `offers to sell you ${d.mw} MW` : `wants to buy ${d.mw} MW`;
    this.toast(`${t.name} ${verb} for $${d.price}/mo. Open Region to answer.`, 'info', 6500, 'deal');
    this.changed('deals');
  }

  // Work out what the region adds to this city right now.
  recompute() {
    const w = this.w, s = w.stats, me = this.me, ext = w.ext;
    let imp = 0, exp = 0, paid = 0, earned = 0;
    for (const d of this.deals()) {
      if (d.status !== 'active') continue;
      if (d.to === me) { imp += d.mw; paid += d.price; }
      if (d.from === me) { exp += d.mw; earned += d.price; }
    }
    ext.importMW = imp;
    ext.exportMW = exp;
    const linked = this.links().map((id) => this.city(id)).filter(Boolean);
    const workers = s.pop * 0.5;
    const unemp = Math.max(0, workers - s.jobs), open = Math.max(0, s.jobs - workers);
    let theirOpen = 0, theirIdle = 0, trade = 0;
    for (const c of linked) {
      theirOpen += c.openJobs;
      theirIdle += c.unemployed;
      trade += Math.sqrt(Math.max(0, s.pop) + c.pop) * 0.6;
    }
    ext.commuteJobs = Math.round(Math.min(theirOpen * 0.4, Math.max(unemp, 40 + s.pop * 0.08)));
    ext.commuteWorkers = Math.round(Math.min(theirIdle * 0.4, Math.max(open, 30 + s.jobs * 0.08)));
    const built = this.r.built.filter((id) => this.isLinked(id)).length;
    const items = [];
    if (built) items.push({ label: 'Highway upkeep', amount: -built * HIGHWAY_UPKEEP });
    if (trade) items.push({ label: 'Regional trade', amount: Math.round(trade) });
    if (earned) items.push({ label: 'Power sales', amount: earned });
    if (paid) items.push({ label: 'Power bought', amount: -paid });
    ext.regionItems = items;
  }

  // For the 3D view.
  viewList() {
    const links = new Set(this.links());
    return this.neighbours().slice(0, 6).map((c) => ({ ...c, linked: links.has(c.id) }));
  }
}
