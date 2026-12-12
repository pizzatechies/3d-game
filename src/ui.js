// HUD: top bar, tool dock, side panels, toasts and the getting-started card.
import { TOOLS, MONTHS, RANKS } from './config.js';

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
  bulldoze: '<path d="M4 7h16M10 7V4h4v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
};
const DOTS = { res: 'var(--r)', com: 'var(--c)', ind: 'var(--i)' };

const VIEWS = [
  ['none', 'Normal', 'The city as it is', 'transparent'],
  ['power', 'Power grid', 'Yellow is powered, red is dark', 'linear-gradient(90deg,#ffd640 50%,#dc323c 50%)'],
  ['smog', 'Pollution', 'Darker brown is dirtier air', 'linear-gradient(90deg,rgba(150,80,40,.25),#a24a28)'],
  ['value', 'Land value', 'Red is low, teal is high', 'linear-gradient(90deg,#e6463c,#e6dc3c,#1edcbe)'],
];

const $ = (id) => document.getElementById(id);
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

  buildTools() {
    const html = TOOLS.map((t, k) => {
      const sep = k === 1 || k === 5 || k === 9 ? '<span class="sep"></span>' : '';
      const cost = t.cost ? `<small>$${t.cost.toLocaleString()}</small>` : '<small>&nbsp;</small>';
      const dot = DOTS[t.id] ? `<i class="dot" style="background:${DOTS[t.id]}"></i>` : '';
      return `${sep}<button data-tool="${t.id}" title="${esc(t.name)} (${t.key})">${dot}<kbd>${t.key}</kbd><svg viewBox="0 0 24 24">${ICONS[t.id]}</svg><b>${esc(t.name)}</b>${cost}</button>`;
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
    $('rank').textContent = RANKS[w.rankIndex][1];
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
  }

  closePanel() {
    this.panel = null;
    $('panel').hidden = true;
    document.querySelectorAll('.menu button[data-panel]').forEach((b) => b.classList.remove('on'));
    this.a.panelClosed?.();
  }

  inspectOpen() { return this.panel === 'inspect'; }

  showInspect(info) {
    this.panel = 'inspect';
    $('panel').hidden = false;
    document.querySelectorAll('.menu button[data-panel]').forEach((b) => b.classList.remove('on'));
    const rows = info.rows.map(([k, v, bad]) => `<dt>${esc(k)}</dt><dd class="${bad ? 'bad' : ''}">${esc(v)}</dd>`).join('');
    $('panelBody').innerHTML = `<h3>${esc(info.title)}</h3><p class="sub">${esc(info.sub || `Tile ${info.x}, ${info.z}`)}</p><dl class="rows">${rows}</dl>`;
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
    const html = `<h3>Map views</h3><p class="sub">Tint the map to find problems</p><div class="opts">${VIEWS.map(([id, name, desc, sw]) =>
      `<button data-view="${id}" class="${cur === id ? 'on' : ''}"><span class="swatch" style="background:${sw};${id === 'none' ? 'border:1px solid var(--line)' : ''}"></span><span><b>${name}</b><small>${desc}</small></span></button>`).join('')}</div>`;
    $('panelBody').innerHTML = html;
  }

  renderCity(w) {
    const saved = this.a.hasSave();
    $('panelBody').innerHTML = `<h3>${esc(w.name)}</h3><p class="sub">${esc(RANKS[w.rankIndex][1])} · founded ${esc(String(w.seed).slice(-4))}</p>
      <label class="field"><span>City name</span><input id="nameInput" maxlength="24" value="${esc(w.name)}"></label>
      <div class="btnrow"><button class="btn primary" data-act="save">Save city</button><button class="btn" data-act="load" ${saved ? '' : 'disabled'}>Load save</button></div>
      <p class="hint" id="saveNote">${saved ? 'The city also saves itself every year.' : 'Saves stay in this browser.'}</p>
      <h4>New city</h4>
      <div class="btnrow"><button class="btn" data-act="new-town">Starter town</button><button class="btn" data-act="new-empty">Empty land</button></div>
      <h4>Controls</h4>
      <ul class="keylist">
        <li><kbd>1</kbd>–<kbd>0</kbd> pick a tool · <kbd>Esc</kbd> cancel</li>
        <li>Right-drag or <kbd>Q</kbd> <kbd>E</kbd> to rotate</li>
        <li>Scroll or <kbd>R</kbd> <kbd>F</kbd> to zoom</li>
        <li><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>, middle-drag or Inspect-drag to move</li>
        <li><kbd>P</kbd> pause · <kbd>V</kbd> map views · <kbd>Ctrl</kbd>+<kbd>Z</kbd> undo</li>
        <li>Touch: one finger builds, two fingers move, pinch and twist</li>
      </ul>
      <div class="btnrow" style="margin-top:12px"><button class="btn" data-act="guide">Show getting started</button></div>`;
  }

  panelClick(e) {
    const v = e.target.closest('[data-view]');
    if (v) { this.a.setOverlay(v.dataset.view); this.renderViews(); return; }
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    if (act === 'save') { this.a.save(); const n = $('saveNote'); if (n) n.textContent = 'Saved in this browser.'; this.renderCity(this.a.world()); }
    if (act === 'load') this.a.load();
    if (act === 'new-town') this.a.newCity(true);
    if (act === 'new-empty') this.a.newCity(false);
    if (act === 'guide') { this.showGuide(); this.closePanel(); }
  }

  panelInput(e) {
    if (e.target.id === 'tax') {
      this.a.setTax(+e.target.value);
      $('taxOut').textContent = `${e.target.value}%`;
    }
    if (e.target.id === 'nameInput') this.a.rename(e.target.value.trim() || 'Gridhaven');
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

  loaded() { const l = $('loading'); l.classList.add('gone'); setTimeout(() => l.remove(), 600); }
}
