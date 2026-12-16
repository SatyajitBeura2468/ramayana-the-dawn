// Web Audio procedural sound engine: SFX + Act-aware ambient drone / percussion / thunder.
const ACT = {
  dawn:    { f: 55,   p: 0.25 },
  mist:    { f: 65.4, p: 0.15 },
  eclipse: { f: 41.2, p: 0.9 },
  storm:   { f: 46.2, p: 1.0 },
  newdawn: { f: 73.4, p: 0.2 }
};

class AudioEngine {
  constructor() { this.ctx = null; this.master = null; this.vol = 0.7; this.act = 'dawn'; this.step = 0; this.d1 = null; this.d2 = null; }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    this.ctx = new C();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.vol;
    this.master.connect(this.ctx.destination);
    const sr = this.ctx.sampleRate;
    this.nb = this.ctx.createBuffer(1, sr, sr);
    const d = this.nb.getChannelData(0);
    for (let i = 0; i < sr; i++) d[i] = Math.random() * 2 - 1;
    this._drone();
    this._perc();
  }

  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = v; }

  _drone() {
    const c = this.ctx;
    const g = c.createGain(); g.gain.value = 0.06; g.connect(this.master);
    this.d1 = c.createOscillator(); this.d1.type = 'sine';
    this.d2 = c.createOscillator(); this.d2.type = 'triangle';
    this.d1.connect(g); this.d2.connect(g);
    const lfo = c.createOscillator(); lfo.frequency.value = 0.12;
    const lg = c.createGain(); lg.gain.value = 0.03;
    lfo.connect(lg); lg.connect(g.gain);
    this.d1.start(); this.d2.start(); lfo.start();
    this.setAct(this.act);
  }

  setAct(a) {
    this.act = a;
    if (!this.d1) return;
    const p = ACT[a] || ACT.dawn, t = this.ctx.currentTime;
    this.d1.frequency.setTargetAtTime(p.f, t, 1.5);
    this.d2.frequency.setTargetAtTime(p.f * 1.5 * 1.004, t, 1.5);
  }

  _perc() {
    setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const p = (ACT[this.act] || ACT.dawn).p;
      this.step = (this.step + 1) % 8;
      if (this.step % 4 === 0 && Math.random() < p + 0.2) this.tone(95, 0.35, 'sine', 0.22 * p + 0.05, 38);
      else if (Math.random() < p * 0.5) this.noise(0.08, 0.04 * p, 3000, 'highpass');
    }, 420);
  }

  _env(g, t, a, dur, vol) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  tone(f, dur, type = 'sine', vol = 0.2, to = null, delay = 0) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    this._env(g, t, Math.min(0.02, dur / 4), dur, vol);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  noise(dur, vol = 0.2, freq = 2000, type = 'lowpass', sweepTo = null, delay = 0) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = this.nb; s.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    const g = c.createGain(); this._env(g, t, Math.min(0.02, dur / 4), dur, vol);
    s.connect(f); f.connect(g); g.connect(this.master);
    s.start(t); s.stop(t + dur + 0.05);
  }

  // ---- SFX ----
  draw()   { this.noise(0.25, 0.05, 600); this.tone(180, 0.25, 'sine', 0.05, 260); }
  shoot()  { this.noise(0.12, 0.12, 1500, 'highpass', 4000); this.tone(520, 0.12, 'sawtooth', 0.08, 140); }
  empty()  { this.tone(120, 0.08, 'square', 0.05); }
  hit()    { this.tone(220, 0.08, 'square', 0.07, 120); }
  kill()   { this.tone(400, 0.25, 'sawtooth', 0.1, 80); }
  hurt()   { this.noise(0.2, 0.3, 400); this.tone(90, 0.25, 'sine', 0.25, 50); }
  shield() { this.tone(440, 0.5, 'sine', 0.15, 880); this.tone(660, 0.5, 'triangle', 0.06, 1320); }
  reflect(){ this.tone(1200, 0.2, 'triangle', 0.12, 600); }
  heal()   { this.tone(660, 0.12, 'sine', 0.04, 880); }
  click()  { this.tone(800, 0.05, 'sine', 0.05); }
  revive() { [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.5, 'sine', 0.12, null, i * 0.12)); }
  astra(i) {
    if (i === 1) { this.noise(0.5, 0.3, 3000, 'lowpass', 200); this.tone(120, 0.5, 'sawtooth', 0.15, 40); }
    else if (i === 2) { this.tone(300, 0.4, 'sine', 0.18, 700); this.noise(0.4, 0.15, 1200, 'lowpass', 300); }
    else if (i === 3) { this.noise(0.5, 0.25, 400, 'bandpass', 2500); }
    else if (i === 4) { this.tone(90, 0.5, 'sawtooth', 0.18, 60); this.tone(135, 0.5, 'square', 0.06, 90); }
    else if (i === 5) { this.tone(60, 0.9, 'sine', 0.5, 25); this.noise(1.0, 0.4, 2500, 'lowpass', 120); this.tone(880, 0.6, 'triangle', 0.1, 220); }
    else this.hit();
  }
  conch() {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    const l = c.createOscillator(), lg = c.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(196, t); o.frequency.linearRampToValueAtTime(233, t + 0.6);
    l.frequency.value = 5.5; lg.gain.value = 5; l.connect(lg); lg.connect(o.frequency);
    f.type = 'lowpass'; f.frequency.value = 900;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.3, t + 0.4);
    g.gain.setValueAtTime(0.3, t + 1.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
    o.connect(f); f.connect(g); g.connect(this.master);
    o.start(t); l.start(t); o.stop(t + 2.7); l.stop(t + 2.7);
  }
  thunder() { this.noise(2.5, 0.5, 400, 'lowpass', 80); this.tone(40, 2.5, 'sine', 0.3, 25); }
  // Phase 3.7b: soft rain ambience (looping filtered noise), level 0..1; safe to call every frame
  setRain(v) {
    this.rainTarget = v;
    if (!this.ctx) return;
    if (!this.rainG) {
      const c = this.ctx, s = c.createBufferSource(), hp = c.createBiquadFilter(), lp = c.createBiquadFilter();
      s.buffer = this.nb; s.loop = true; s.playbackRate.value = 0.9; hp.type = 'highpass'; hp.frequency.value = 700; lp.type = 'lowpass'; lp.frequency.value = 7000;
      this.rainG = c.createGain(); this.rainG.gain.value = 0; s.connect(hp); hp.connect(lp); lp.connect(this.rainG); this.rainG.connect(this.master); s.start();
    }
    if (this.rainSet !== v) { this.rainSet = v; this.rainG.gain.setTargetAtTime(v * 0.16, this.ctx.currentTime, 0.9); }
  }
}

export const audio = new AudioEngine();
