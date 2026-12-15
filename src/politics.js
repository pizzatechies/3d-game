// Politics: the mayor's approval rating, elections every four years and the
// climb from Mayor to Governor (of the region) to President.
import { N, T, Z, S, MONTHS, SVC_TIERS, MAX_TIER } from './config.js';
import { personName, townName } from './names.js';

export const OFFICES = {
  mayor: { name: 'Mayor', next: 'governor' },
  governor: { name: 'Governor', next: 'president' },
  president: { name: 'President', next: null },
};

export const POLICIES = {
  roads: { name: 'Road fund', desc: 'Road and bridge upkeep is halved.' },
  green: { name: 'Clean air act', desc: 'All pollution is 20% lower.' },
  industry: { name: 'Industrial zones', desc: 'More demand for industry.' },
  tourism: { name: 'Tourism drive', desc: 'More demand for shops.' },
};

export const REQUIRE = {
  governor: { pop: 2000, approval: 55 },
  president: { pop: 8000, approval: 60, office: 'governor' },
};

const ELECTION_MONTH = 10; // November
const CAMPAIGN_MONTH = 8; // September

const PLATFORMS = {
  tax: 'promises to cut taxes',
  jobs: 'promises jobs for everyone',
  power: 'promises to keep the lights on',
  smog: 'promises clean air',
  value: 'promises nicer neighbourhoods',
  debt: 'promises to balance the books',
  growth: 'promises a growing city',
  services: 'promises more parks and schools',
  none: 'promises a fresh start',
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// Which years hold the election for an office (years count from 1).
export const electionYear = (office, y) => (office === 'governor' ? y % 4 === 2 : y % 4 === 0);
export const nextElectionYear = (office, y, month) => {
  let yy = y;
  if (month > ELECTION_MONTH) yy++;
  while (!electionYear(office, yy)) yy++;
  return yy;
};

export function defaultPolitics(year) {
  return {
    office: 'mayor', approval: 55, since: year, drivers: [], campaign: null, running: false,
    policy: null, endorsements: 0, career: [{ year, text: 'Founded the city as mayor' }],
  };
}

export class Politics {
  // region: an object with candidates(office), links(), endorsements(),
  // governorPolicy() and onOfficeChange(office); may be null in tests.
  constructor(world, region = null) {
    this.w = world;
    this.region = region;
    if (!world.politics) world.politics = defaultPolitics(world.year);
    this.p = world.politics;
    this.refreshPerks();
  }

  get office() { return this.p.office; }
  title() { return `${OFFICES[this.p.office].name} ${this.w.mayor}`; }

  // ----- approval -----
  measure() {
    const w = this.w, s = w.stats;
    let homes = 0, smog = 0, value = 0, built = 0, dark = 0, capitol = 0, served = 0;
    const amen = [];
    for (let i = 0; i < N * N; i++) {
      const t = w.type[i];
      if (t === T.SVC && w.anchor[i] === i && (w.svc[i] === S.PARK || w.svc[i] === S.SCHOOL || w.svc[i] === S.CAPITOL)) {
        // upgraded parks and schools serve a wider area
        const tier = Math.min(MAX_TIER, w.upg[i]);
        amen.push([i % N, (i / N) | 0, w.svc[i] === S.PARK ? 5 + tier : 9 + tier * 2]);
        if (w.svc[i] === S.CAPITOL) capitol = SVC_TIERS[S.CAPITOL][tier].approval;
      }
    }
    for (let i = 0; i < N * N; i++) {
      const t = w.type[i];
      if (t === T.ZONE && w.level[i] > 0) {
        built++;
        if (!w.powered[i]) dark++;
        if (w.zone[i] === Z.R) {
          homes++; smog += w.smog[i]; value += w.value[i];
          const x = i % N, z = (i / N) | 0;
          if (amen.some(([ax, az, r]) => Math.abs(ax - x) <= r && Math.abs(az - z) <= r)) served++;
        }
      }
    }
    const workers = s.pop * 0.5;
    const jobs = s.jobs + (w.ext.commuteJobs || 0);
    const unemp = workers > 20 ? clamp((workers - jobs) / workers, 0, 1) : 0;
    const h = w.history;
    const past = h.length > 3 ? h[h.length - 4].pop : 0;
    return {
      unemp,
      darkShare: built ? dark / built : 0,
      smog: homes ? smog / homes : 0,
      value: homes ? value / homes : 40,
      growing: h.length > 3 && s.pop > past * 1.01 && s.pop > 30,
      services: homes ? served / homes : 0,
      capitol,
    };
  }

  computeApproval() {
    const w = this.w, p = this.p;
    const m = this.measure();
    const d = [];
    const add = (key, label, v) => { if (Math.abs(v) >= 0.5) d.push({ key, label, v: Math.round(v) }); };
    add('tax', w.tax <= 9 ? 'Low taxes' : 'High taxes', (9 - w.tax) * 2.2);
    add('jobs', 'Unemployment', -60 * m.unemp);
    add('power', 'Power cuts', -50 * m.darkShare);
    add('smog', 'Pollution at home', -0.5 * m.smog);
    add('value', m.value >= 35 ? 'Nice neighbourhoods' : 'Run-down homes', (m.value - 35) * 0.4);
    add('services', 'Parks and schools', m.services * 8);
    if (w.funds < 0) add('debt', 'City in debt', -15);
    else if (w.lastBudget.net < 0 && w.history.length) add('debt', 'Losing money', -4);
    else if (w.history.length) add('budget', 'Healthy budget', 3);
    if (m.growing) add('growth', 'Growing city', 4);
    if (m.capitol) add('capitol', 'The Capitol', m.capitol);
    if (p.office !== 'mayor') add('office', 'Prestige of office', 3);
    const target = clamp(50 + d.reduce((a, x) => a + x.v, 0), 5, 95);
    p.approval = clamp(p.approval + (target - p.approval) * 0.3, 1, 99);
    d.sort((a, b) => a.v - b.v);
    p.drivers = d;
    p.target = Math.round(target);
    return p.approval;
  }

  weakest() {
    const d = this.p.drivers.filter((x) => x.v < 0);
    return d.length ? d[0].key : 'none';
  }

  // ----- calendar -----
  // Call once at the start of every month (after the sim's endMonth).
  monthly() {
    const w = this.w, p = this.p;
    this.computeApproval();
    const y = w.year, mo = w.month;
    if (mo === CAMPAIGN_MONTH && !p.campaign) {
      if (electionYear(p.office, y)) this.openCampaign('reelect');
      else if (p.running && this.canRun().ok) this.openCampaign('race');
    }
    if (p.running && !this.canRun().ok && !p.campaign) p.running = false;
    if (mo === ELECTION_MONTH && p.campaign) this.holdElection();
    this.refreshPerks();
  }

  nextOffice() { return OFFICES[this.p.office].next; }

  // Can the player stand for the next office this cycle?
  canRun() {
    const next = this.nextOffice();
    const w = this.w, p = this.p;
    if (!next) return { ok: false, why: 'You hold the highest office.' };
    const r = REQUIRE[next];
    const checks = [
      { label: `${r.pop.toLocaleString()} people`, ok: w.stats.pop >= r.pop },
      { label: `${r.approval}% approval`, ok: p.approval >= r.approval },
    ];
    const year = nextElectionYear(next, w.year, w.month);
    const thisYear = year === w.year && w.month <= ELECTION_MONTH - 1;
    const ok = checks.every((c) => c.ok);
    return { ok, office: next, checks, year, thisYear, why: ok ? '' : 'Meet the requirements to run.' };
  }

  run() {
    const c = this.canRun();
    if (!c.ok || !c.thisYear) return false;
    this.p.running = true;
    if (this.w.month >= CAMPAIGN_MONTH && !this.p.campaign) this.openCampaign('race');
    this.w.emit('politics', { type: 'running', office: c.office });
    return true;
  }

  withdraw() {
    const p = this.p;
    p.running = false;
    if (p.campaign && p.campaign.type === 'race') p.campaign = null;
  }

  rivalFor(office) {
    const w = this.w;
    const r = this.region?.candidates?.(office) || [];
    const best = r.slice().sort((a, b) => b.score - a.score)[0];
    if (best) return { name: best.mayor, from: best.name, score: best.score, id: best.id || null };
    const rand = Math.random;
    if (office === 'president') return { name: personName(rand), from: 'the national party', score: 60 + w.year * 3 + rand() * 15 };
    if (office === 'governor') return { name: personName(rand), from: townName(rand), score: 30 + w.year * 2 + rand() * 10 };
    return { name: personName(rand), from: w.name, score: 0 };
  }

  openCampaign(type) {
    const p = this.p, w = this.w;
    const office = type === 'reelect' ? p.office : this.nextOffice();
    const rival = this.rivalFor(office);
    const uncontested = type === 'reelect' && office === 'mayor' && w.stats.pop < 200;
    p.campaign = {
      type, office, year: w.year, uncontested,
      rival: { name: rival.name, from: rival.from, id: rival.id || null },
      platform: PLATFORMS[this.weakest()] || PLATFORMS.none,
    };
    w.emit('politics', { type: 'campaign', campaign: p.campaign });
  }

  myScore(office) {
    const w = this.w, p = this.p;
    const links = this.region?.linkCount?.() || 0;
    const endorse = this.region?.endorsements?.() || 0;
    p.endorsements = endorse;
    return Math.sqrt(Math.max(0, w.stats.pop)) * (p.approval / 50) + links * 6 + endorse * 10 + (office === 'president' ? 20 : 0);
  }

  voteShare(office, type) {
    const p = this.p;
    const noise = (Math.random() - 0.5) * 6;
    if (type === 'reelect' && office === 'mayor') return clamp(20 + p.approval * 0.6 + noise, 3, 97);
    const me = this.myScore(office);
    const rival = Math.max(1, this.rivalFor(office).score);
    const tilt = type === 'reelect' ? 3 : 0; // incumbents get a small edge
    return clamp(50 + 45 * (me - rival) / (me + rival) + tilt + noise * 0.75, 3, 97);
  }

  holdElection() {
    const p = this.p, w = this.w, c = p.campaign;
    p.campaign = null;
    if (c.type === 'race') p.running = false;
    const share = c.uncontested ? 100 : Math.round(this.voteShare(c.office, c.type));
    const won = share > 50;
    const name = OFFICES[c.office].name;
    const result = { type: 'election', office: c.office, kind: c.type, won, share, rival: c.rival, year: w.year, uncontested: c.uncontested };
    if (won) {
      if (c.type === 'race') {
        const prev = p.office;
        p.office = c.office;
        p.since = w.year;
        p.approval = Math.min(99, p.approval + 4);
        if (!p.policy && c.office === 'governor') p.policy = null;
        this.log(`Elected ${name} with ${share}% of the vote`);
        this.region?.onOfficeChange?.(p.office, prev);
      } else {
        p.approval = Math.min(99, p.approval + 2);
        this.log(c.uncontested ? `Re-elected ${name}, unopposed` : `Re-elected ${name} with ${share}%`);
      }
    } else if (c.type === 'race') {
      this.log(`Lost the race for ${name} to ${c.rival.name} (${share}%)`);
    } else {
      const prev = p.office;
      this.log(`Lost re-election as ${name} to ${c.rival.name} (${share}%)`);
      if (prev !== 'mayor') {
        p.office = 'mayor';
        p.since = w.year;
        p.policy = null;
        this.region?.onOfficeChange?.('mayor', prev, c.rival);
      }
      result.ousted = prev === 'mayor';
    }
    this.refreshPerks();
    w.emit('politics', result);
    return result;
  }

  // The mayor lost but the player keeps the city.
  stayOn() {
    this.p.approval = 50;
    this.p.since = this.w.year;
    this.log('Stayed on after a recall vote');
  }

  setOffice(office, why) {
    const p = this.p;
    if (p.office === office) return;
    const prev = p.office;
    p.office = office;
    p.since = this.w.year;
    if (office === 'mayor') p.policy = null;
    if (why) this.log(why);
    this.refreshPerks();
    this.w.emit('politics', { type: 'office', office, prev, why });
  }

  setPolicy(key) {
    if (this.p.office === 'mayor' || (key && !POLICIES[key])) return false;
    this.p.policy = key;
    this.log(key ? `Enacted the ${POLICIES[key].name}` : 'Repealed the regional policy');
    this.refreshPerks();
    this.region?.onPolicy?.(key);
    return true;
  }

  log(text) {
    const p = this.p;
    p.career.push({ year: this.w.year, month: this.w.month, text });
    if (p.career.length > 30) p.career.shift();
  }

  // Monthly money and the regional policy that come with office.
  refreshPerks() {
    const w = this.w, p = this.p, pop = w.stats.pop || 0;
    const items = [];
    if (p.office === 'governor') items.push({ label: 'State grant', amount: 300 + Math.round(pop / 40) });
    if (p.office === 'president') items.push({ label: 'Federal funding', amount: 1500 + Math.round(pop / 20) });
    w.ext.officeItems = items;
    const regional = this.region?.governorPolicy?.();
    w.ext.policy = regional !== undefined ? regional : (p.office !== 'mayor' ? p.policy : null);
  }

  nextElectionText() {
    const p = this.p, w = this.w;
    const y = nextElectionYear(p.office, w.year, w.month);
    return `${MONTHS[ELECTION_MONTH]}, Year ${y}`;
  }
}
