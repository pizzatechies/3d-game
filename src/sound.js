// Tiny synthesized sound effects (no audio files needed).
export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    try { this.muted = localStorage.getItem('gridhaven-muted') === '1'; } catch { /* storage unavailable */ }
  }

  unlock() {
    if (this.ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    } catch { this.ctx = null; }
  }

  setMuted(m) {
    this.muted = m;
    try { localStorage.setItem('gridhaven-muted', m ? '1' : '0'); } catch { /* ignore */ }
  }

  tone(freq, dur, { type = 'sine', vol = 0.12, at = 0, slide = 0 } = {}) {
    const c = this.ctx;
    const t = c.currentTime + at;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  noise(dur, vol = 0.1) {
    const c = this.ctx;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 900;
    const g = c.createGain();
    g.gain.value = vol;
    src.connect(f).connect(g).connect(c.destination);
    src.start();
  }

  play(name) {
    if (this.muted || !this.ctx) return;
    try {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      switch (name) {
        case 'build': this.tone(520, 0.09, { type: 'triangle', slide: 1.5 }); break;
        case 'bulldoze': this.noise(0.22, 0.18); break;
        case 'error': this.tone(160, 0.18, { type: 'square', vol: 0.05 }); break;
        case 'click': this.tone(880, 0.04, { type: 'sine', vol: 0.05 }); break;
        case 'upgrade':
          [587, 880].forEach((f, k) => this.tone(f, 0.12, { type: 'triangle', vol: 0.08, slide: 1.2, at: k * 0.07 }));
          break;
        case 'rank':
          [523, 659, 784, 1046].forEach((f, k) => this.tone(f, 0.25, { type: 'triangle', vol: 0.09, at: k * 0.09 }));
          break;
        default: break;
      }
    } catch { /* audio refused */ }
  }
}
