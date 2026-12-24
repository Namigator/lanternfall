// All sound is synthesized here. Interface: new Sound() · unlock() (from a click or key) · play(name, options) · muted (saved) · Sound.offline(seconds, rate): the same sounds for a video, placed at `at` seconds; finish() -> AudioBuffer.
const NOTE = { fire: 196, storm: 293.7, wind: 261.6, bronze: 98, dusk: 155.6, gravity: 82.4, force: 174.6, frost: 392, bow: 329.6, arcane: 277.2, tide: 220, blood: 116.5, tin: 349.2, shade: 138.6, dawn: 246.9 };
/** The later fighters cast with the first five's voices. */
const VOICE = { gravity: 'dusk', force: 'wind', frost: 'bronze', bow: 'wind', arcane: 'dusk', tide: 'wind', blood: 'fire', tin: 'storm', shade: 'dusk', dawn: 'bronze' };

export class Sound {
  constructor() { this.ctx = null; try { this.off = localStorage.getItem('lanternfall-muted') === '1'; } catch { this.off = false; } this.last = {}; }
  static offline(seconds, rate) { const s = new Sound(); s.off = false; s.at = 0; s.#wire(new OfflineAudioContext(2, Math.ceil(seconds * rate), rate)); return s; }
  finish() { return this.ctx.startRendering(); }
  get #now() { return this.at ?? this.ctx.currentTime; }
  get muted() { return this.off; }
  set muted(v) { this.off = v; try { localStorage.setItem('lanternfall-muted', v ? '1' : '0'); } catch {} if (this.out) this.out.gain.setTargetAtTime(v ? 0 : 0.5, this.ctx.currentTime, 0.02); }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    this.#wire(new AudioContext());
  }
  #wire(c) {
    this.ctx = c; const comp = c.createDynamicsCompressor(); this.out = c.createGain(); this.out.gain.value = this.off ? 0 : 0.5; this.out.connect(comp).connect(c.destination);
    const n = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  #env(g, peak, attack, length, t) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + length); }
  tone(f0, f1, length, peak, type = 'sine', wait = 0, attack = 0.004) { const c = this.ctx, t = this.#now + wait, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + length); this.#env(g, peak, attack, length, t); o.connect(g).connect(this.out); o.start(t); o.stop(t + length + attack + 0.05); }
  hiss(f0, f1, q, length, peak, wait = 0, type = 'bandpass', attack = 0.01) { const c = this.ctx, t = this.#now + wait, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + length); this.#env(g, peak, attack, length, t); s.connect(b).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + length + attack + 0.05); }
  /** Bell partials: struck metal, not a whole-number overtone series. */
  bell(f, length, peak, wait = 0) { for (const [k, a] of [[1, 1], [2.01, 0.6], [2.76, 0.45], [5.4, 0.25], [8.9, 0.12]]) this.tone(f * k, f * k * 0.998, length / Math.sqrt(k), peak * a, 'sine', wait); }

  play(name, o = {}) {
    name = VOICE[name] ?? name;
    if (!this.ctx || this.off || this.at === undefined && this.ctx.state !== 'running') return;
    const now = this.#now; if (now - (this.last[name] ?? -1) < 0.03) return; this.last[name] = now;
    const r = 0.94 + Math.random() * 0.12, h = o.heavy ? 1 : 0;
    switch (name) {
      case 'swing': this.hiss(900 * r, 2600 * r, 1.4, 0.13 + h * 0.08, 0.16 + h * 0.08); break;
      case 'hit': this.tone((h ? 130 : 180) * r, 45, 0.16 + h * 0.12, 0.6 + h * 0.2); this.hiss(1800 * r, 500, 0.8, 0.08 + h * 0.07, 0.4); if (o.element) this.tone(NOTE[o.element] * 4, NOTE[o.element] * 2, 0.12, 0.07, 'triangle'); break;
      case 'block': this.bell(820 * r, 0.14, 0.12); this.hiss(3000, 1800, 1, 0.05, 0.2); break;
      case 'parry': this.bell(1320 * r, 0.7, 0.2); this.hiss(5200, 2600, 1, 0.09, 0.3); break;
      case 'perfect': this.tone(880, 1760, 0.18, 0.1, 'triangle'); break;
      case 'stack': this.bell(520 * 1.122 ** (o.n ?? 1), 0.35, 0.09); break;
      case 'break': this.hiss(3200, 300, 0.7, 0.35, 0.5); this.tone(220, 60, 0.35, 0.4, 'sawtooth'); break;
      case 'dodge': this.hiss(500, 1500, 0.9, 0.16, 0.14); break;
      case 'fire': this.hiss(260, 700, 0.6, 0.55, 0.42, 0.06, 'lowpass', 0.09); this.hiss(2400, 1200, 2, 0.3, 0.05, 0.1); break;
      case 'storm': for (let i = 0; i < 5; i++) this.hiss(3800 * (0.7 + Math.random() * 0.6), 1700, 3, 0.03, 0.26, i * 0.035 + Math.random() * 0.02); this.tone(110, 70, 0.22, 0.13, 'sawtooth'); break;
      case 'wind': this.hiss(420, 1900, 1.8, 0.45, 0.3, 0, 'bandpass', 0.08); break;
      case 'bronze': this.bell(147 * r, 1.0, 0.24, 0.12); break;
      case 'dusk': this.tone(233, 116, 0.6, 0.15, 'triangle', 0, 0.12); this.tone(247, 113, 0.6, 0.1, 'sawtooth', 0, 0.15); this.hiss(700, 240, 2, 0.5, 0.12); break;
      case 'boom': this.tone(95 * r, 28, 0.5, 0.75); this.hiss(900, 120, 0.6, 0.45, 0.5, 0, 'lowpass'); if (o.element === 'bronze') this.bell(98, 1.8, 0.2); break;
      case 'ult': { const f = NOTE[o.element] ?? 196; [1, 1.5, 2, 3].forEach((k, i) => this.tone(f * k, f * k, 0.8, 0.13, 'triangle', i * 0.07, 0.03)); this.hiss(200, 5000, 1.5, 0.8, 0.22, 0, 'bandpass', 0.5); this.tone(60, 40, 0.8, 0.45); break; }
      case 'ko': this.tone(120, 24, 0.9, 0.9); this.bell(196, 2.6, 0.24, 0.1); break;
      case 'gong': this.bell(110, 2.4, 0.26); break;
      case 'click': this.tone(660, 520, 0.05, 0.08, 'triangle'); break;
      case 'win': [261.6, 329.6, 392, 523.3].forEach((f, i) => this.bell(f, 1.1, 0.12, i * 0.13)); break;
      case 'lose': [261.6, 233.1, 196].forEach((f, i) => this.tone(f, f * 0.99, 0.7, 0.13, 'triangle', i * 0.2)); break;
    }
  }
}
