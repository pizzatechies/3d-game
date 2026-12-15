// HUD: top bar, tool dock, side panels, toasts and the getting-started card.
import { TOOLS, MONTHS, RANKS } from './config.js';
import { OFFICES, POLICIES, REQUIRE } from './politics.js';
import { HIGHWAY_COST, HIGHWAY_UPKEEP, MW_PRICE } from './region/region.js';

const ICONS = {
  inspect: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/>',
  road: '<path d="M7 3 4.5 21M17 3l2.5 18M12 4v3M12 10.5v3M12 17v3"/>',
  res: '<path d="M4 11 12 4l8 7v9H4z"/><path d="M10 20v-5h4v5"/>',
  com: '<path d="M4 9h16l-1.5-5h-13z"/><path d="M5 9v11h14V9"/><path d="M10 20v-6h4v6"/>',
  ind: '<path d="M3 20V11l5 3v-3l5 3V5h4v15z"/><path d="M3 20h18"/>',
  coal: '<path d="M13 2 5 14h6l-1 8 8-12h-6z"/>',
  wind: '<path d="M12 11v10M12 11V3M12 11l7 4.5M12 11l-7 4.5M9 21h6"/>',
  park: '<circle cx="12" cy="9" r="5.5"/><path d="M12 14.5V21M8 21h8"/>',
  school: '<path d="m3 9 9-5 9 5-9 5z"/><path d="M7 11.5V16c3 2 7 2 10 0v-4.5M21 9v6"/>',
  capitol: '<path d="M3 20h18M5 20v-8M9.5 20v-8M14.5 20v-8M19 20v-8M3.5 12h17"/><path d="M6 12a6 6 0 0 1 12 0"/><path d="M12 6V3"/>',
  upgrade: '<path d="M12 20V9M7 13.5l5-5 5 5"/><path d="M5 4h14"/>',
  bulldoze: '<path d="M4 7h16M10 7V4h4v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
};
export const SVG = {
  dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><path class="f" d="M9 9.5a1.2 1.2 0 1 0 0-.01zM15 15.5a1.2 1.2 0 1 0 0-.01zM15 9.5a1.2 1.2 0 1 0 0-.01zM9 15.5a1.2 1.2 0 1 0 0-.01z"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
};
const SEP_BEFORE = new Set(['road', 'coal', 'upgrade']);
const OFFICE_NAME = (o) => OFFICES[o]?.name || 'Mayor';
const DOTS = { res: 'var(--r)', com: 'var(--c)', ind: 'var(--i)' };

const VIEWS = [
  ['none', 'Normal', 'The city as it is', 'transparent'],
  ['power', 'Power grid', 'Yellow is powered, red is dark', 'linear-gradient(90deg,#ffd640 50%,#dc323c 50%)'],
  ['smog', 'Pollution', 'Darker brown is dirtier air', 'linear-gradient(90deg,rgba(150,80,40,.25),#a24a28)'],
  ['value', 'Land value', 'Red is low, teal is high', 'linear-gradient(90deg,#e6463c,#e6dc3c,#1edcbe)'],
];

const SKIES = [
  ['cycle', 'Day and night', 'The sun sets and the city lights up'],
  ['day', 'Always day', 'Keep the sun up'],
  ['night', 'Always night', 'City lights all the time'],
];

const $ = (id) => document.getElementById(id);
// the studio credit, with the Pizza Technologies emblem from the page's symbols
const CREDIT = '<a class="ptCredit" href="https://pizzatechnologies.dpdns.org/" target="_blank" rel="noopener" title="Pizza Technologies">'
  + '<small>Built by</small><svg class="ptMark" aria-hidden="true"><use href="#ptEmblem"/></svg><span>Pizza<b>Technologies</b></span></a>';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (v) => (v < 0 ? '-$' : '$') + Math.abs(Math.round(v)).toLocaleString();

export class UI {
  constructor(actions) {
    this.a = actions;
    this.panel = null;
    this.guideSteps = [];
    this.buildTools();
    this.bind();
  }

  buildTools(unlocked = new Set()) {
    this.unlocked = unlocked;
    const html = TOOLS.filter((t) => !t.locked || unlocked.has(t.locked)).map((t) => {
      const sep = SEP_BEFORE.has(t.id) ? '<span class="sep"></span>' : '';
      const cost = t.cost ? `<small>$${t.cost.toLocaleString()}</small>` : '<small>&nbsp;</small>';
      const dot = DOTS[t.id] ? `<i class="dot" style="background:${DOTS[t.id]}"></i>` : '';
      return `${sep}<button data-tool="${t.id}" class="${t.locked ? 'special' : ''}" title="${esc(t.name)} (${t.key})">${dot}<kbd>${t.key}</kbd><svg viewBox="0 0 24 24">${ICONS[t.id]}</svg><b>${esc(t.name)}</b>${cost}</button>`;
    }).join('');
    $('tools').innerHTML = html;
  }

  bind() {
    $('tools').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-tool]');
      if (b) this.a.setTool(b.dataset.tool);
    });
    document.querySelectorAll('.speed button').forEach((b) => b.addEventListener('click', () => this.a.setSpeed(+b.dataset.speed)));
    document.querySelectorAll('.menu button[data-panel]').forEach((b) => b.addEventListener('click', () => this.togglePanel(b.dataset.panel)));
    $('brand').addEventListener('click', () => this.togglePanel('city'));
    $('undoBtn').addEventListener('click', () => this.a.undo());
    $('muteBtn').addEventListener('click', () => this.a.toggleMute());
    $('panelClose').addEventListener('click', () => this.closePanel());
    $('guideClose').addEventListener('click', () => this.hideGuide());
    $('panelBody').addEventListener('click', (e) => this.panelClick(e));
    $('panelBody').addEventListener('input', (e) => this.panelInput(e));
    $('panelBody').addEventListener('change', (e) => this.panelChange(e));
    $('panelBody').addEventListener('submit', (e) => this.panelSubmit(e));
    $('modal').addEventListener('click', (e) => this.modalClick(e));
    $('modal').addEventListener('submit', (e) => { e.preventDefault(); this.modalSubmit(); });
    $('approvalStat').addEventListener('click', () => this.togglePanel('office'));
    // never swap panel contents under a pressed pointer
    $('panel').addEventListener('pointerdown', () => { this.pdown = true; });
    const lift = () => {
      if (!this.pdown) return;
      this.pdown = false;
      if (this.rgPending) setTimeout(() => { this.rgPending = false; this.refreshPanel('region'); }, 0);
    };
    // a scroll by touch ends in pointercancel, not pointerup
    window.addEventListener('pointerup', lift);
    window.addEventListener('pointercancel', lift);
  }

  setTool(id, hint) {
    document.querySelectorAll('#tools button').forEach((b) => b.classList.toggle('on', b.dataset.tool === id));
    const btn = document.querySelector(`#tools button[data-tool="${id}"]`);
    if (btn) btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (hint) this.toast(hint, 'info', 3200, 'hint');
  }

  setSpeed(s) { document.querySelectorAll('.speed button').forEach((b) => b.classList.toggle('on', +b.dataset.speed === s)); }
  setMuted(m) { $('muteBtn').classList.toggle('muted', m); }

  // ---------- stats ----------
  update(w) {
    const s = w.stats;
    $('cityName').textContent = w.name;
    const p = w.politics;
    $('rank').textContent = `${OFFICE_NAME(p?.office)} ${w.mayor} · ${RANKS[w.rankIndex][1]}`;
    if (p) {
      const a = Math.round(p.approval);
      const el = $('approval');
      el.textContent = `${a}%`;
      el.className = a < 40 ? 'down' : a >= 60 ? 'up' : '';
      $('approvalStat').title = `Approval rating. ${p.campaign ? 'Election in November!' : ''}`;
      $('approvalStat').classList.toggle('campaign', !!p.campaign);
    }
    const f = $('funds');
    f.textContent = money(w.funds);
    f.classList.toggle('neg', w.funds < 0);
    const net = w.lastBudget.net;
    const n = $('net');
    n.textContent = w.history.length ? `${net >= 0 ? '+' : ''}${money(net)}/mo` : '';
    n.className = net >= 0 ? 'up' : 'down';
    $('pop').textContent = s.pop.toLocaleString();
    $('jobs').textContent = s.jobs.toLocaleString();
    $('date').textContent = `${MONTHS[w.month]}, Year ${w.year}`;
    const bar = (el, v) => {
      const h = Math.min(1, Math.abs(v)) * 15;
      el.style.height = `${Math.max(2, h)}px`;
      el.style.top = v >= 0 ? `${15 - Math.max(2, h)}px` : '15px';
      el.style.opacity = v >= 0 ? 1 : 0.45;
    };
    bar($('dR'), w.demand.r); bar($('dC'), w.demand.c); bar($('dI'), w.demand.i);
    $('undoBtn').disabled = !w.undoStack.length;
    if (this.panel === 'budget') this.renderBudget(w, true);
  }

  setClock(text, night) {
    if (this.clockText !== text) { this.clockText = text; $('clock').textContent = text; }
    if (this.clockNight !== night) { this.clockNight = night; $('clockIcon').classList.toggle('night', night); }
  }

  setRegionBadge(n, status) {
    const b = $('regionBadge');
    b.hidden = !n;
    b.textContent = n > 9 ? '9+' : String(n);
    $('regionBtn').dataset.status = status;
  }

  // ---------- panels ----------
  togglePanel(name) {
    if (this.panel === name) return this.closePanel();
    this.openPanel(name);
  }

  openPanel(name) {
    this.panel = name;
    $('panel').hidden = false;
    document.querySelectorAll('.menu button[data-panel]').forEach((b) => b.classList.toggle('on', b.dataset.panel === name));
    const w = this.a.world();
    if (name === 'budget') this.renderBudget(w);
    else if (name === 'views') this.renderViews();
    else if (name === 'city') this.renderCity(w);
    else if (name === 'office') this.renderOffice();
    else if (name === 'region') this.renderRegion(true);
  }

  refreshPanel(name) {
    if (this.panel !== name) return;
    if (name === 'office') this.renderOffice();
    else if (name === 'region') this.renderRegion(false);
  }

  closePanel() {
    this.panel = null;
    $('panel').hidden = true;
    document.querySelectorAll('.menu button[data-panel]').forEach((b) => b.classList.remove('on'));
    this.a.panelClosed?.();
  }

  inspectOpen() { return this.panel === 'inspect'; }

  showInspect(info) {
    const fresh = this.panel !== 'inspect';
    this.panel = 'inspect';
    $('panel').hidden = false;
    document.querySelectorAll('.menu button[data-panel]').forEach((b) => b.classList.remove('on'));
    const rows = info.rows.map(([k, v, bad]) => `<dt>${esc(k)}</dt><dd class="${bad ? 'bad' : ''}">${esc(v)}</dd>`).join('');
    const html = `<h3>${esc(info.title)}</h3><p class="sub">${esc(info.sub || `Tile ${info.x}, ${info.z}`)}</p><dl class="rows">${rows}</dl>${this.upgradeHtml(info.up)}`;
    // live refreshes leave the panel alone while it is pressed, so a tap on
    // Upgrade is never lost to a redraw
    if (!fresh && (html === this.inspectHtml || this.pdown)) return;
    this.inspectHtml = html;
    $('panelBody').innerHTML = html;
  }

  upgradeHtml(o) {
    if (!o) return '';
    const steps = o.levels.map((name, k) => `<li class="${k <= o.tier ? 'have' : ''}${k === o.tier ? ' now' : ''}">${esc(name)}</li>`).join('');
    let body;
    if (!o.next) body = `<p class="hint">${esc(o.why || 'Fully upgraded')}. Nothing more to add here.</p>`;
    else {
      const gains = o.gains.map(([k, a, b]) => `<dt>${esc(k)}</dt><dd>${esc(a)} → <b>${esc(b)}</b></dd>`).join('');
      const blocked = o.why ? `<p class="hint bad">${esc(o.why)}.</p>` : !o.afford ? `<p class="hint bad">Not enough money yet.</p>` : '';
      const street = o.street ? `<button class="btn" data-act="upgrade-street" ${o.street.afford ? '' : 'disabled'}>Whole street · ${o.street.n} tiles · ${money(o.street.cost)}</button>` : '';
      // the buttons are a direct child of the panel body so they can stay
      // pinned to the bottom of a short (phone) panel while the rest scrolls
      body = `<p class="upnext">Next: <b>${esc(o.next)}</b></p>${o.blurb ? `<p class="hint">${esc(o.blurb)}</p>` : ''}
        ${gains ? `<dl class="rows gains">${gains}</dl>` : ''}${blocked}
        <div class="btnrow upbtns"><button class="btn primary" data-act="upgrade" ${o.why || !o.afford ? 'disabled' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS.upgrade}</svg>Upgrade · ${money(o.cost)}</button>${street}</div>`;
    }
    return `<h4>Upgrade</h4><ol class="tiers">${steps}</ol>${body}`;
  }

  renderBudget(w, live = false) {
    const b = w.lastBudget, s = w.stats;
    if (live && document.activeElement && document.activeElement.id === 'tax') {
      // keep slider focus; only refresh numbers
    }
    const items = b.items.length ? b.items : [{ label: 'Taxes', amount: 0 }];
    const rows = items.map((it) => `<dt>${esc(it.label)}</dt><dd class="${it.amount < 0 ? 'bad' : ''}">${money(it.amount)}</dd>`).join('');
    const hist = w.history.slice(-36);
    const maxPop = Math.max(1, ...hist.map((h) => h.pop));
    const maxF = Math.max(1, ...hist.map((h) => Math.abs(h.funds)));
    const popBars = hist.map((h) => `<span style="height:${(h.pop / maxPop) * 100}%"></span>`).join('');
    const fBars = hist.map((h) => `<span class="${h.funds < 0 ? 'neg' : ''}" style="height:${(Math.abs(h.funds) / maxF) * 100}%"></span>`).join('');
    const pct = s.powerCap ? Math.min(100, (s.powerUse / s.powerCap) * 100) : (s.powerUse ? 100 : 0);
    const html = `<h3>Budget</h3><p class="sub">Last month ${b.net >= 0 ? 'earned' : 'lost'} ${money(Math.abs(b.net))}</p>
      <div class="tax"><input id="tax" type="range" min="0" max="20" step="1" value="${w.tax}" aria-label="Tax rate"><output id="taxOut">${w.tax}%</output></div>
      <p class="hint">Higher taxes bring in more money but slow growth. 9% is neutral.</p>
      <h4>Last month</h4>
      <dl class="rows">${rows}<dt class="total">Net</dt><dd class="total ${b.net < 0 ? 'bad' : ''}">${money(b.net)}</dd></dl>
      <h4>Power</h4>
      <dl class="rows"><dt>Demand</dt><dd class="${s.powerUse > s.powerCap ? 'bad' : ''}">${s.powerUse} of ${s.powerCap} MW</dd></dl>
      <div class="meter"><span class="${s.powerUse > s.powerCap ? 'over' : ''}" style="width:${pct}%"></span></div>
      ${hist.length > 1 ? `<h4>Population, last ${hist.length} months</h4><div class="bars">${popBars}</div>
      <h4>Treasury</h4><div class="bars money">${fBars}</div>` : '<p class="hint">History appears after the first month.</p>'}`;
    if (live) {
      // avoid resetting the slider while it is being dragged
      const tax = document.getElementById('tax');
      if (tax && document.activeElement === tax) return;
    }
    $('panelBody').innerHTML = html;
  }

  renderViews() {
    const cur = this.a.overlay();
    const sky = this.a.skyMode();
    const html = `<h3>Map views</h3><p class="sub">Tint the map to find problems</p><div class="opts">${VIEWS.map(([id, name, desc, sw]) =>
      `<button data-view="${id}" class="${cur === id ? 'on' : ''}"><span class="swatch" style="background:${sw};${id === 'none' ? 'border:1px solid var(--line)' : ''}"></span><span><b>${name}</b><small>${desc}</small></span></button>`).join('')}</div>
      <h4>Sky</h4><div class="opts">${SKIES.map(([id, name, desc]) =>
      `<button data-sky="${id}" class="${sky === id ? 'on' : ''}"><span class="swatch sky-${id}"></span><span><b>${name}</b><small>${desc}</small></span></button>`).join('')}</div>`;
    $('panelBody').innerHTML = html;
  }

  renderCity(w) {
    const saved = this.a.hasSave();
    $('panelBody').innerHTML = `<h3>${esc(w.name)}</h3><p class="sub">${esc(RANKS[w.rankIndex][1])} · founded ${esc(String(w.seed).slice(-4))}</p>
      <label class="field"><span>City name</span><input id="nameInput" maxlength="24" value="${esc(w.name)}"></label>
      <label class="field"><span>Mayor's name</span><input id="mayorInput" maxlength="24" value="${esc(w.mayor)}"></label>
      <div class="btnrow"><button class="btn primary" data-act="save">Save city</button><button class="btn" data-act="load" ${saved ? '' : 'disabled'}>Load save</button></div>
      <p class="hint" id="saveNote">${saved ? 'The city also saves itself every year.' : 'Saves stay in this browser.'}</p>
      <h4>New city</h4>
      <div class="btnrow"><button class="btn" data-act="new">Found a new city…</button></div>
      <p class="hint">Your current city is replaced. Save it first if you want to come back to it.</p>
      <h4>Controls</h4>
      <ul class="keylist">
        <li><kbd>1</kbd>–<kbd>0</kbd> pick a tool · <kbd>U</kbd> upgrade · <kbd>Esc</kbd> cancel</li>
        <li>Tap anything with Inspect to upgrade it</li>
        <li>Right-drag or <kbd>Q</kbd> <kbd>E</kbd> to rotate</li>
        <li>Scroll or <kbd>R</kbd> <kbd>F</kbd> to zoom</li>
        <li><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>, middle-drag or Inspect-drag to move</li>
        <li><kbd>P</kbd> pause · <kbd>V</kbd> map views · <kbd>Ctrl</kbd>+<kbd>Z</kbd> undo</li>
        <li><kbd>O</kbd> office · <kbd>G</kbd> region · <kbd>N</kbd> day/night</li>
        <li>Touch: one finger builds, two fingers move, pinch and twist</li>
      </ul>
      <div class="btnrow" style="margin-top:12px"><button class="btn" data-act="guide">Show getting started</button></div>
      <p class="madeBy">${CREDIT}</p>`;
  }

  panelClick(e) {
    const v = e.target.closest('[data-view]');
    if (v) { this.a.setOverlay(v.dataset.view); this.renderViews(); return; }
    const sk = e.target.closest('[data-sky]');
    if (sk) { this.a.setSky(sk.dataset.sky); this.renderViews(); return; }
    const pol = e.target.closest('[data-policy]');
    if (pol) { this.a.setPolicy(pol.dataset.policy || null); this.renderOffice(); return; }
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act, id = b.dataset.id;
    if (act === 'upgrade' || act === 'upgrade-street') { this.a.upgrade(act === 'upgrade-street'); return; }
    if (act === 'run') { this.a.run(); this.renderOffice(); return; }
    if (act === 'withdraw') { this.a.withdraw(); this.renderOffice(); return; }
    if (act === 'rg-create') { this.a.regionCreate(); return; }
    if (act === 'rg-join') { const inp = $('joinCode'); this.a.regionJoin(inp ? inp.value : ''); return; }
    if (act === 'rg-leave') { this.confirmLeave = !this.confirmLeave; this.renderRegion(true); return; }
    if (act === 'rg-leave-yes') { this.confirmLeave = false; this.a.regionLeave(); return; }
    if (act === 'rg-copy') { this.a.copyCode(); return; }
    if (act === 'link') { this.a.connect(id); return; }
    if (act === 'unlink') { this.a.disconnect(id); return; }
    if (act === 'sell' || act === 'buy') { this.a.deal(id, act, +b.dataset.mw); return; }
    if (act === 'accept') { this.a.acceptDeal(id); return; }
    if (act === 'end') { this.a.endDeal(id); return; }
    if (act === 'gift') { this.a.gift(id, +b.dataset.amount); return; }
    if (act === 'endorse') { this.a.endorse(id); return; }
    if (act === 'open') { this.openCard = this.openCard === id ? null : id; this.renderRegion(false); return; }
    if (act === 'save') { this.a.save(); const n = $('saveNote'); if (n) n.textContent = 'Saved in this browser.'; this.renderCity(this.a.world()); }
    if (act === 'load') this.a.load();
    if (act === 'new') this.showFound(false);
    if (act === 'guide') { this.showGuide(); this.closePanel(); }
  }

  panelInput(e) {
    if (e.target.id === 'tax') {
      this.a.setTax(+e.target.value);
      $('taxOut').textContent = `${e.target.value}%`;
    }
    if (e.target.id === 'nameInput') this.a.rename(e.target.value.trim() || 'Civitas');
    if (e.target.id === 'mayorInput') this.a.renameMayor(e.target.value.trim() || 'Mayor');
  }

  panelChange(e) {
    if (e.target.id === 'nameInput' || e.target.id === 'mayorInput') this.a.namesChanged?.();
  }

  panelSubmit(e) {
    e.preventDefault();
    if (e.target.id === 'chatForm') {
      const inp = $('chatInput');
      if (inp && this.a.say(inp.value)) inp.value = '';
    } else if (e.target.id === 'joinForm') {
      const inp = $('joinCode');
      this.a.regionJoin(inp ? inp.value : '');
    } else if (e.target.id === 'serverForm') {
      const inp = $('serverAddr');
      this.a.setServer(inp ? inp.value : '');
    }
  }

  // ---------- office ----------
  renderOffice() {
    const w = this.a.world(), pol = this.a.politics(), p = w.politics;
    if (!p) return;
    const a = Math.round(p.approval);
    const drivers = p.drivers.length ? p.drivers.map((d) => {
      const wdt = Math.min(50, Math.abs(d.v) * 2);
      return `<li><span>${esc(d.label)}</span><span class="dbar"><i class="${d.v < 0 ? 'neg' : 'pos'}" style="width:${wdt}%;${d.v < 0 ? `right:50%` : 'left:50%'}"></i></span><b class="${d.v < 0 ? 'bad' : 'good'}">${d.v > 0 ? '+' : ''}${d.v}</b></li>`;
    }).join('') : '<li class="hint">Your rating settles after the first month.</li>';
    const c = p.campaign;
    const campaign = c ? `<div class="callout ${c.type === 'reelect' ? 'warn' : ''}"><b>${c.type === 'reelect' ? 'Re-election' : `Running for ${esc(OFFICE_NAME(c.office))}`} in November</b>
      <span>${c.uncontested ? 'Nobody is running against you.' : `${esc(c.rival.name)} of ${esc(c.rival.from)} ${esc(c.platform)}.`} ${c.type === 'reelect' && w.politics.office === 'mayor' ? 'Keep approval above 50% to win.' : 'Approval, population, highways and endorsements all count.'}</span></div>` : '';
    const run = pol.canRun();
    let runHtml = '';
    if (run.office) {
      const req = REQUIRE[run.office];
      const checks = run.checks.map((k) => `<li class="${k.ok ? 'ok' : ''}">${esc(k.label)}</li>`).join('');
      const extra = run.office === 'president' ? '<li class="ok">Serve as Governor</li>' : '';
      let btn;
      if (p.running) btn = `<button class="btn" data-act="withdraw">Withdraw from the race</button><p class="hint">You are on the ballot. The campaign opens in September, Year ${run.year}.</p>`;
      else if (!run.ok) btn = `<p class="hint">Meet these to stand for ${esc(OFFICE_NAME(run.office))}. The next race is in Year ${run.year}.</p>`;
      else if (!run.thisYear) btn = `<p class="hint">You qualify. The next race is in November, Year ${run.year}; come back that year to enter.</p>`;
      else btn = `<button class="btn primary" data-act="run">Run for ${esc(OFFICE_NAME(run.office))}</button><p class="hint">The vote is in November.</p>`;
      void req;
      runHtml = `<h4>Next step: ${esc(OFFICE_NAME(run.office))}</h4><ul class="checks">${checks}${extra}</ul>${btn}`;
    } else runHtml = '<h4>Top of the ladder</h4><p class="hint">You are President. Build the Capitol and keep the country happy.</p>';
    const gov = this.a.region().governor();
    const perks = [];
    if (p.office === 'governor') perks.push(`State grant of $${(300 + Math.round(w.stats.pop / 40)).toLocaleString()} a month`, 'Set one regional policy');
    if (p.office === 'president') perks.push(`Federal funding of $${(1500 + Math.round(w.stats.pop / 20)).toLocaleString()} a month`, 'Build the Capitol (key C)', 'Set national policy');
    const policy = p.office === 'mayor' ? '' : `<h4>Policy</h4><div class="opts">${Object.entries(POLICIES).map(([k, v]) =>
      `<button data-policy="${k}" class="${p.policy === k ? 'on' : ''}"><span><b>${esc(v.name)}</b><small>${esc(v.desc)}</small></span></button>`).join('')}
      ${p.policy ? '<button data-policy=""><span><b>No policy</b><small>Repeal the current one</small></span></button>' : ''}</div>`;
    const career = p.career.slice().reverse().map((e) => `<li><small>Y${e.year}</small>${esc(e.text)}</li>`).join('');
    $('panelBody').innerHTML = `<h3>${esc(OFFICE_NAME(p.office))} ${esc(w.mayor)}</h3>
      <p class="sub">In office since Year ${p.since} · next election ${esc(pol.nextElectionText())}</p>
      <div class="aprbox"><b class="${a < 40 ? 'bad' : a >= 60 ? 'good' : ''}">${a}%</b><span>approval<small>heading for ${p.target ?? a}%</small></span>
      <div class="meter"><span class="${a < 40 ? 'over' : a >= 60 ? 'good' : ''}" style="width:${a}%"></span><i style="left:50%"></i></div></div>
      ${campaign}
      <h4>What people think</h4><ul class="drivers">${drivers}</ul>
      ${perks.length ? `<h4>Perks of office</h4><ul class="checks">${perks.map((x) => `<li class="ok">${esc(x)}</li>`).join('')}</ul>` : ''}
      ${policy}
      ${runHtml}
      <h4>Region</h4><p class="hint">${gov ? (gov.me ? 'You are the Governor of this region.' : `Governor: ${esc(gov.mayor)} of ${esc(gov.city)}.`) : 'The governorship is vacant.'} ${p.endorsements ? `${p.endorsements} neighbour${p.endorsements > 1 ? 's' : ''} back you.` : ''}</p>
      <h4>Career</h4><ul class="career">${career}</ul>`;
  }

  // ---------- region ----------
  renderRegion(full) {
    const rg = this.a.region(), w = this.a.world();
    const body = $('panelBody');
    if (full || !$('rgMain') || this.rgMode !== `${rg.mode}:${rg.code}:${rg.canGoOnline}`) {
      this.rgMode = `${rg.mode}:${rg.code}:${rg.canGoOnline}`;
      const chat = rg.mode === 'online' ? `<h4>Chat</h4><div id="rgChat" class="chat"></div>
        <form id="chatForm" class="chatform"><input id="chatInput" maxlength="160" placeholder="Say something to the region" autocomplete="off"><button class="btn primary">Send</button></form>` : '';
      body.innerHTML = `<h3>Region</h3><p class="sub" id="rgSub"></p><div id="rgHead"></div><div id="rgMain"></div>${chat}<h4>News</h4><ul id="rgNews" class="news"></ul>`;
      this.renderRegionHead(rg);
      full = true;
    }
    const st = { solo: 'Offline region', connecting: 'Connecting…', online: 'Online', offline: 'Offline · changes will sync', readonly: 'Online · view only' }[rg.status] || rg.status;
    $('rgSub').innerHTML = `<span class="pill ${esc(rg.status)}">${esc(st)}</span> ${rg.mode === 'online' ? `Region <b>${esc(rg.code)}</b>` : 'Computer-run towns'}`;
    const gov = rg.governor();
    const cities = rg.neighbours();
    const deals = rg.deals();
    const me = rg.me;
    const links = new Set(rg.links());
    const govLine = `<p class="govline">${gov ? (gov.me ? 'You are the Governor.' : `Governor: <b>${esc(gov.mayor)}</b> of ${esc(gov.city)}`) : 'No Governor yet.'}</p>`;
    const cards = cities.length ? cities.map((c) => {
      const linked = links.has(c.id);
      const myDeals = deals.filter((d) => d.from === c.id || d.to === c.id);
      const dealRows = myDeals.map((d) => {
        const selling = d.from === me;
        const what = `${selling ? 'You sell' : 'You buy'} ${d.mw} MW · $${d.price}/mo`;
        if (d.status === 'active') return `<div class="deal active"><span>${what}</span><button class="mini" data-act="end" data-id="${esc(d.id)}">End</button></div>`;
        if (d.by === me) return `<div class="deal"><span>Offer sent: ${what}</span><button class="mini" data-act="end" data-id="${esc(d.id)}">Cancel</button></div>`;
        return `<div class="deal offer"><span>${esc(c.name)} offers: ${what}</span><button class="mini primary" data-act="accept" data-id="${esc(d.id)}">Accept</button><button class="mini" data-act="end" data-id="${esc(d.id)}">No</button></div>`;
      }).join('');
      const pw = c.power >= 0 ? `${c.power} MW spare` : `${-c.power} MW short`;
      const open = this.openCard === c.id || myDeals.some((d) => d.status === 'offer' && d.by !== me);
      const office = c.office !== 'mayor' ? ` · ${esc(OFFICE_NAME(c.office))}` : '';
      const who = c.ai ? `Mayor ${esc(c.mayor)} · computer town` : `${esc(OFFICE_NAME(c.office === 'mayor' ? 'mayor' : c.office))} ${esc(c.mayor)}${c.online ? ' · <span class="live">playing now</span>' : ''}`;
      const actions = !linked ? `<button class="btn primary" data-act="link" data-id="${esc(c.id)}" ${rg.status === 'readonly' ? 'disabled' : ''}>Build highway · $${HIGHWAY_COST.toLocaleString()}</button>
          <p class="hint">Then trade power and share commuters. Upkeep $${HIGHWAY_UPKEEP}/mo.</p>` :
        `<div class="btnrow">
          <button class="mini" data-act="sell" data-id="${esc(c.id)}" data-mw="100">Sell 100 MW</button>
          <button class="mini" data-act="sell" data-id="${esc(c.id)}" data-mw="300">Sell 300 MW</button>
          <button class="mini" data-act="buy" data-id="${esc(c.id)}" data-mw="100">Buy 100 MW</button>
          <button class="mini" data-act="buy" data-id="${esc(c.id)}" data-mw="300">Buy 300 MW</button>
        </div>
        <div class="btnrow">
          <button class="mini" data-act="gift" data-id="${esc(c.id)}" data-amount="500">Gift $500</button>
          <button class="mini" data-act="gift" data-id="${esc(c.id)}" data-amount="2000">Gift $2,000</button>
          ${c.ai ? '' : `<button class="mini ${rg.r.endorse === c.id ? 'on' : ''}" data-act="endorse" data-id="${esc(c.id)}">${rg.r.endorse === c.id ? 'Endorsed' : 'Endorse'}</button>`}
          <button class="mini" data-act="unlink" data-id="${esc(c.id)}">Close highway</button>
        </div><p class="hint">Power trades at $${MW_PRICE.toFixed(2)} per MW a month.</p>`;
      return `<div class="ncard ${linked ? 'linked' : ''}" data-city="${esc(c.id)}">
        <button class="nhead" data-act="open" data-id="${esc(c.id)}"><span><b>${esc(c.name)}</b><small>${who}</small></span>
          <span class="nstat"><b>${c.pop.toLocaleString()}</b><small>${linked ? 'linked' : 'people'}${office}</small></span></button>
        ${open ? `<div class="nbody"><dl class="rows"><dt>Power</dt><dd class="${c.power < 0 ? 'bad' : ''}">${pw}</dd><dt>Open jobs</dt><dd>${c.openJobs.toLocaleString()}</dd><dt>Looking for work</dt><dd>${c.unemployed.toLocaleString()}</dd><dt>Approval</dt><dd>${c.approval}%</dd>${c.endorse === me ? '<dt>Backs you</dt><dd>Yes</dd>' : ''}</dl>${dealRows}${actions}</div>` : dealRows}
      </div>`;
    }).join('') : `<p class="empty">${rg.mode === 'online' ? 'No other cities yet. Share the region code with friends so they can join.' : 'No neighbours.'}</p>`;
    const ext = w.ext;
    const summary = links.size ? `<p class="hint">Highways bring ${ext.commuteJobs} jobs for your residents and ${ext.commuteWorkers} workers for your businesses.${ext.importMW ? ` Importing ${ext.importMW} MW.` : ''}${ext.exportMW ? ` Exporting ${ext.exportMW} MW.` : ''}</p>` : '';
    const mainHtml = `${govLine}${summary}<div class="ncards">${cards}</div>`;
    if (this.pdown && !full) this.rgPending = true;
    else if (mainHtml !== this.rgMainHtml || full) { this.rgMainHtml = mainHtml; $('rgMain').innerHTML = mainHtml; }
    const chatEl = $('rgChat');
    if (chatEl) {
      const atBottom = chatEl.scrollHeight - chatEl.scrollTop - chatEl.clientHeight < 30;
      chatEl.replaceChildren(...(rg.live.chat.length ? rg.live.chat.map((m) => {
        const row = document.createElement('div');
        row.className = m.from === me ? 'msg me' : 'msg';
        const who = document.createElement('b');
        who.textContent = m.from === me ? 'You' : `${m.mayor || 'Someone'} (${m.name || '?'})`;
        const t = document.createElement('span');
        t.textContent = m.text;
        row.append(who, t);
        return row;
      }) : [Object.assign(document.createElement('p'), { className: 'hint', textContent: 'No messages yet.' })]));
      if (atBottom) chatEl.scrollTop = chatEl.scrollHeight;
      const inp = $('chatInput');
      if (inp) inp.disabled = rg.status === 'readonly';
    }
    $('rgNews').replaceChildren(...rg.r.news.slice(-8).reverse().map((n) => {
      const li = document.createElement('li');
      const s = document.createElement('small');
      s.textContent = n.when;
      li.append(s, document.createTextNode(n.text));
      return li;
    }));
  }

  renderRegionHead(rg) {
    let h;
    if (rg.mode === 'online') {
      h = `<div class="code"><span>Region code</span><b id="rgCode">${esc(rg.code)}</b><button class="mini" data-act="rg-copy" title="Copy code"><svg viewBox="0 0 24 24">${SVG.copy}</svg>Copy</button></div>
        <p class="hint">${rg.backend?.kind === 'artifact' ? 'Friends open this game from the same shared link, go to Region and join with this code. Share it with them as Contributor or Editor so they can take part.' : rg.backend?.remote ? `Friends connect to the same server (${esc(rg.backend.remote)}), go to Region and join with this code.` : 'Friends open this same server address, go to Region and join with this code.'}</p>
        ${rg.status === 'readonly' ? '<p class="callout warn">You can watch this region but not take part: ask the owner to give you Contributor or Editor access.</p>' : ''}
        ${this.confirmLeave ? '<div class="callout warn"><b>Leave this region?</b><span>Your highways and power deals in it end.</span><div class="btnrow"><button class="btn" data-act="rg-leave">Stay</button><button class="btn primary" data-act="rg-leave-yes">Leave</button></div></div>' : '<div class="btnrow"><button class="btn" data-act="rg-leave">Leave region</button></div>'}`;
    } else {
      const can = rg.canGoOnline;
      h = `<p class="hint">Play with friends: create an online region and share its code, or join theirs. Your city keeps working offline and syncs when you are back.</p>
        <div class="btnrow"><button class="btn primary" data-act="rg-create" ${can ? '' : 'disabled'}>Create online region</button></div>
        <form id="joinForm" class="joinrow"><input id="joinCode" maxlength="40" placeholder="Code, e.g. MAPLE-RIVER-482" autocomplete="off" ${can ? '' : 'disabled'}><button class="btn" ${can ? '' : 'disabled'}>Join</button></form>
        ${can ? '' : `<p class="hint">${rg.backendKnown ? (this.a.canPickServer() ? 'To play online, connect to a Civitas server below.' : 'Online play needs the game opened from its shared Claude link, or from the Civitas server (npm start).') : 'Looking for the online service…'}</p>`}
        ${rg.backendKnown && this.a.canPickServer() && (!rg.backend || rg.backend.remote) ? `<form id="serverForm" class="joinrow"><input id="serverAddr" maxlength="200" placeholder="Server, e.g. my-civitas.onrender.com" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(rg.backend?.remote || '')}"><button class="btn">${rg.backend ? 'Change' : 'Connect'}</button></form>
        <p class="hint">${rg.backend ? `Server: ${esc(rg.backend.remote)}. Clear the box and press Change to play offline only.` : 'Run your own with npm start, or use one a friend shares.'}</p>` : ''}`;
    }
    $('rgHead').innerHTML = h;
  }

  // ---------- modals ----------
  showModal(html, kind) {
    this.modalKind = kind;
    $('modalCard').innerHTML = html;
    $('modal').hidden = false;
    const f = $('modalCard').querySelector('input, button.primary');
    if (f) setTimeout(() => f.focus(), 30);
  }

  hideModal() {
    const was = this.modalKind;
    $('modal').hidden = true;
    this.modalKind = null;
    if (was) this.a.modalClosed?.(was);
  }
  modalOpen() { return !$('modal').hidden; }

  showFound(first, defaults = {}) {
    this.foundFirst = first;
    this.foundStart = defaults.town === false ? 'empty' : 'town';
    const dice = (k) => `<button type="button" class="dice" data-dice="${k}" title="Random name"><svg viewBox="0 0 24 24">${SVG.dice}</svg></button>`;
    this.showModal(`<form id="foundForm">
      <h2>${first ? 'Found your city' : 'Found a new city'}</h2>
      <p class="sub">Name your city and its first mayor. You can rename both later from the city menu.</p>
      <label class="field"><span>City name</span><div class="inrow"><input id="fCity" maxlength="24" required value="${esc(defaults.city || '')}">${dice('city')}</div></label>
      <label class="field"><span>Your name, Mayor</span><div class="inrow"><input id="fMayor" maxlength="24" required value="${esc(defaults.mayor || '')}">${dice('mayor')}</div></label>
      <div class="opts two">
        <button type="button" data-start="town" class="${this.foundStart === 'town' ? 'on' : ''}"><span><b>Starter town</b><small>A small town, ready to grow</small></span></button>
        <button type="button" data-start="empty" class="${this.foundStart === 'empty' ? 'on' : ''}"><span><b>Empty land</b><small>Start from the first road</small></span></button>
      </div>
      <div class="btnrow">${first ? '' : '<button type="button" class="btn" data-modal="cancel">Cancel</button>'}<button class="btn primary">Found city</button></div>
      <p class="madeBy">${CREDIT}</p>
    </form>`, 'found');
  }

  showElection(r, { onNew, onStay } = {}) {
    this.electionCb = { onNew, onStay };
    const office = OFFICE_NAME(r.office);
    const title = r.won ? (r.kind === 'race' ? `You are the new ${office}!` : `Re-elected ${office}`) : (r.kind === 'race' ? `You lost the race for ${office}` : 'You lost the election');
    const vote = r.uncontested ? '<p class="sub">Nobody stood against you.</p>' :
      `<div class="vote"><div class="me" style="width:${r.share}%"><span>You ${r.share}%</span></div><div class="them"><span>${esc(r.rival.name)} ${100 - r.share}%</span></div></div>`;
    let text = '';
    if (r.won && r.kind === 'race' && r.office === 'governor') text = 'You now lead the region. You get a monthly state grant and can set a regional policy from the Office panel.';
    else if (r.won && r.kind === 'race' && r.office === 'president') text = 'Federal money now flows to your city, and you can build the Capitol (find it in the tool dock).';
    else if (r.won) text = 'Keep your approval up for the next term.';
    else if (r.ousted) text = `${esc(r.rival.name)} takes over City Hall. Start a new city, or stay on: the council lets you keep running the city with your approval reset to 50%.`;
    else if (r.kind === 'race') text = 'You keep your current office. Try again next time.';
    else text = `You go back to being mayor of your city.`;
    const buttons = r.ousted ? '<button class="btn" data-modal="new">Start a new city</button><button class="btn primary" data-modal="stay">Keep playing</button>' : '<button class="btn primary" data-modal="ok">Continue</button>';
    this.showModal(`<h2>${esc(title)}</h2><p class="sub">${esc(office)} election, November Year ${r.year}</p>${vote}<p>${text}</p><div class="btnrow">${buttons}</div>`, 'election');
  }

  modalClick(e) {
    const dice = e.target.closest('[data-dice]');
    if (dice) { const v = this.a.randomName(dice.dataset.dice); $(dice.dataset.dice === 'city' ? 'fCity' : 'fMayor').value = v; return; }
    const st = e.target.closest('[data-start]');
    if (st) {
      this.foundStart = st.dataset.start;
      $('modalCard').querySelectorAll('[data-start]').forEach((b) => b.classList.toggle('on', b === st));
      return;
    }
    const m = e.target.closest('[data-modal]');
    if (!m) return;
    const k = m.dataset.modal;
    if (k === 'cancel' || k === 'ok') this.hideModal();
    if (k === 'new') { this.hideModal(); this.electionCb?.onNew?.(); }
    if (k === 'stay') { this.hideModal(); this.electionCb?.onStay?.(); }
  }

  modalSubmit() {
    if (this.modalKind !== 'found') return;
    const city = $('fCity').value.trim(), mayor = $('fMayor').value.trim();
    if (!city || !mayor) return;
    this.hideModal();
    this.a.found({ city, mayor, town: this.foundStart !== 'empty', first: this.foundFirst });
  }

  // ---------- feedback ----------
  toast(text, kind = 'info', ms = 4200, tag = null) {
    const box = $('toasts');
    if (tag) box.querySelectorAll(`[data-tag="${tag}"]`).forEach((n) => n.remove());
    while (box.children.length > 3) box.firstChild.remove();
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    if (tag) el.dataset.tag = tag;
    el.textContent = text;
    box.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, ms);
  }

  tip(text, x, y, ok = true) {
    const t = $('tip');
    if (!text) { t.style.display = 'none'; return; }
    t.textContent = text;
    t.className = ok ? '' : 'bad';
    t.style.display = 'block';
    t.style.left = `${x}px`;
    t.style.top = `${y}px`;
  }

  moneyFloat(v) {
    if (!v) return;
    const f = $('float'), r = $('funds').getBoundingClientRect();
    f.textContent = money(v);
    f.style.left = `${r.left}px`;
    f.style.top = `${r.bottom + 2}px`;
    f.classList.remove('go');
    void f.offsetWidth;
    f.classList.add('go');
  }

  // ---------- guide ----------
  setGuide(steps) {
    this.guideSteps = steps;
    this.renderGuide();
  }

  renderGuide() {
    $('steps').innerHTML = this.guideSteps.map((s) => `<li class="${s.done ? 'done' : ''}">${esc(s.text)}</li>`).join('');
  }

  showGuide() { $('guide').hidden = false; }
  hideGuide() { $('guide').hidden = true; try { localStorage.setItem('gridhaven-guide', 'hidden'); } catch { /* ignore */ } }
  guideHidden() { try { return localStorage.getItem('gridhaven-guide') === 'hidden'; } catch { return false; } }

  // the splash (the studio credit) stays a moment even when the city loads fast; a tap skips it
  loaded() {
    const l = $('loading');
    if (!l) return;
    let gone = false;
    const go = () => {
      if (gone) return;
      gone = true;
      l.classList.add('gone');
      setTimeout(() => l.remove(), 600);
    };
    l.addEventListener('click', (e) => { if (!e.target.closest('a')) go(); });
    setTimeout(go, Math.max(0, 1600 - performance.now()));
  }
}
