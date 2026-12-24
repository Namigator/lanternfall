// The fight display painted onto video frames, because the page's own HUD is HTML and can't be filmed.
// Interface: new Overlay(ctx, w, h, record, side): `side` stands on the left; with `skills` its cooldowns show too · number(xy, text, opts) · call(text, side, kind) · handle(events) · draw(state). Time is counted in ticks, so every export looks the same.
import { FIGHTERS, RULES } from '../data/fighters.js';

const SERIF = '"Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif', SANS = '"Segoe UI", system-ui, sans-serif', PAPER = '#f7e8cd', LAMP = '#ffa552', BAD = '#ff6a5c';

export class Overlay {
  constructor(c, w, h, rec, side = 0, skills = false) { this.first = side; this.skills = skills; this.c = c; this.w = w; this.h = h; this.rec = rec; this.tall = h > w; this.u = this.tall ? w / 820 : h / 1080; this.t = 0; this.numbers = []; this.calls = []; this.lag = [1, 1]; this.big = null; this.ult = null; this.who = [rec.a, rec.b].map(id => FIGHTERS[id]); }
  number(xy, text, o) { if (xy) this.numbers.push({ x: xy[0] + Math.sin(this.numbers.length * 2.4 + this.t) * 20 * this.u, y: xy[1] - 20 * this.u, text: String(text), o, t: this.t }); }
  call(text, side, kind) { this.calls = this.calls.filter(c => c.side !== side); this.calls.push({ text, side, bad: kind === 'bad', t: this.t }); }
  banner(text, small = '', ticks = 90) { this.big = { text, small, t: this.t, ticks }; }
  handle(events) {
    for (const e of events) {
      if (e.k === 'go') this.banner('Fight', '', 42); else if (e.k === 'ult') this.ult = { name: e.name, side: e.who, t: this.t }; else if (e.k === 'ko') this.banner('Knockout', '', 110); else if (e.k === 'time') this.banner('Time', '', 110);
      else if (e.k === 'match') this.banner(e.winner < 0 ? 'A draw' : `${this.rec.names[e.winner]} wins`, e.winner < 0 ? '' : this.who[e.winner].name, 9999);
    }
  }
  #text(s, x, y, size, { align = 'left', font = SANS, weight = 400, color = PAPER, alpha = 1, edge = 0, max } = {}) {
    const c = this.c; c.globalAlpha = Math.max(0, Math.min(1, alpha)); c.font = `${weight} ${size}px ${font}`; c.textAlign = align; c.textBaseline = 'alphabetic';
    if (edge) { c.lineJoin = 'round'; c.lineWidth = edge; c.strokeStyle = 'rgba(17,13,28,.85)'; c.strokeText(s, x, y, max); } else { c.shadowColor = 'rgba(10,8,22,.9)'; c.shadowBlur = 6 * this.u; }
    c.fillStyle = color; c.fillText(s, x, y, max); c.shadowBlur = 0; c.globalAlpha = 1;
  }
  #bar(x, y, w, h, v, color, right) { const c = this.c; c.fillStyle = color; const n = w * Math.max(0, Math.min(1, v)); c.fillRect(right ? x + w - n : x, y, n, h); }
  draw(s) {
    const { c, w, h, u } = this; this.t++;
    const shade = c.createLinearGradient(0, 0, 0, 170 * u); shade.addColorStop(0, 'rgba(17,16,30,.8)'); shade.addColorStop(1, 'rgba(17,16,30,0)'); c.fillStyle = shade; c.fillRect(0, 0, w, 170 * u);
    const pad = (this.tall ? 26 : 56) * u, mid = (this.tall ? 58 : 74) * u, long = w / 2 - pad - mid;
    s.f.forEach((f, i) => {
      const d = this.who[i], right = i !== this.first, x = right ? w - pad - long : pad, edge = right ? w - pad : pad, align = right ? 'right' : 'left', hp = Math.max(0, f.hp / d.hp); if (f.act !== 'hurt' || hp > this.lag[i]) this.lag[i] += (hp - this.lag[i]) * 0.08;
      this.#text(this.rec.names[i], edge, 46 * u, 31 * u, { align, font: SERIF, max: long * 0.6 }); c.font = `400 ${31 * u}px ${SERIF}`; const wide = Math.min(long * 0.6, c.measureText(this.rec.names[i]).width) + 14 * u;
      this.#text(d.name, edge + (right ? -wide : wide), 45 * u, 19 * u, { align, color: '#d8cbd0', max: long * 0.36 });
      const y = 60 * u, tall = 26 * u, g = c.createLinearGradient(0, y, 0, y + tall); g.addColorStop(0, '#ffe9c0'); g.addColorStop(0.58, d.color); g.addColorStop(1, d.color);
      c.fillStyle = 'rgba(17,16,30,.76)'; c.fillRect(x, y, long, tall); this.#bar(x, y, long, tall, Math.max(hp, this.lag[i]), BAD, right); this.#bar(x, y, long, tall, f.hp > 0 ? Math.max(0.012, hp) : 0, g, right);
      const st = long * 0.4; this.#bar(right ? w - pad - st : x, y + tall + 6 * u, st, 5 * u, f.stamina / RULES.stamina, '#e4e2f4', right);
      const mt = long * 0.6, my = y + tall + 16 * u; c.fillStyle = 'rgba(17,16,30,.7)'; c.fillRect(right ? w - pad - mt : x, my, mt, 9 * u); this.#bar(right ? w - pad - mt : x, my, mt, 9 * u, f.meter / 100, f.meter >= 100 ? '#fff0c8' : '#c99a48', right);
      if (d.stack) for (let k = 0; k < (d.stack.max ?? RULES.stackMax); k++) { const px = edge + (right ? -1 : 1) * (st + (22 + k * 18) * u), py = y + tall + 9 * u, r = 6 * u; c.beginPath(); c.moveTo(px, py - r); c.lineTo(px + r, py); c.lineTo(px, py + r); c.lineTo(px - r, py); c.closePath(); c.fillStyle = k < f.stack ? d.color : 'rgba(17,16,30,.6)'; c.fill(); c.strokeStyle = 'rgba(247,232,205,.65)'; c.lineWidth = u; c.stroke(); }
      const hit = s.f[1 - i]; if (hit.combo >= 2 && s.phase === 'fight') { const cx = right ? w - pad : pad, cy = h * 0.36; this.#text(`${hit.combo} hits`, cx, cy, 54 * u, { align, font: SERIF }); this.#text(`${hit.comboDmg} damage`, cx, cy + 28 * u, 21 * u, { align, color: '#ffdca6' }); }
    });
    if (this.skills && s.phase === 'fight' && !this.ult) {
      const f = s.f[this.first], d = this.who[this.first], r = (this.tall ? 40 : 34) * u, step = (this.tall ? 150 : 128) * u, y = h - (this.tall ? 230 : 92) * u;
      ['q', 'e', 'r', 'f'].forEach((k, i) => {
        const x = w / 2 + (i - 1.5) * step, m = d.moves[k], wait = i < 3 ? f.cd[i] / m.cd : 1 - f.meter / 100, ready = wait <= 0; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = 'rgba(17,16,30,.78)'; c.fill(); if (ready) { c.globalAlpha = 0.42; c.fillStyle = d.color; c.fill(); c.globalAlpha = 1; }
        c.lineWidth = 3 * u; c.strokeStyle = ready ? d.color : 'rgba(247,232,205,.26)'; c.stroke(); if (!ready) { c.beginPath(); c.moveTo(x, y); c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * wait); c.closePath(); c.fillStyle = 'rgba(247,232,205,.2)'; c.fill(); }
        this.#text(i === 3 ? '★' : i < 3 && f.cd[i] > 0 ? String(Math.ceil(f.cd[i] / 60)) : String(i + 1), x, y + 10 * u, 28 * u, { align: 'center', weight: 600, alpha: ready || i < 3 ? 1 : 0.5 }); this.#text(m.name, x, y + r + 24 * u, 17 * u, { align: 'center', color: '#d8cbd0', max: step * 0.96 });
      });
    }
    const sec = Math.ceil(s.clock / 60); this.#text(String(sec), w / 2, 84 * u, 62 * u, { align: 'center', font: SERIF, color: sec <= 10 ? BAD : PAPER });
    this.numbers = this.numbers.filter(n => this.t - n.t < 48);
    for (const n of this.numbers) { const a = (this.t - n.t) / 48, size = (n.o.heavy ? 46 : n.o.small ? 21 : 31) * u * (a < 0.16 ? 1.5 - a * 3.1 : 1); this.#text(n.text, n.x, n.y - (a > 0.16 ? (a - 0.16) * 60 * u : 0), size, { align: 'center', weight: 700, color: n.o.small ? n.o.color : '#fff6e6', edge: 6 * u, alpha: (1 - a) * 3 }); }
    this.calls = this.calls.filter(n => this.t - n.t < 66);
    for (const n of this.calls) { const a = (this.t - n.t) / 66; this.#text(n.text, w * (n.side !== this.first ? 0.74 : 0.26), h * 0.7 - a * 14 * u, 38 * u, { align: 'center', font: SERIF, color: n.bad ? BAD : PAPER, alpha: Math.min(a * 8, (1 - a) * 3.3) }); }
    if (this.ult) { const a = (this.t - this.ult.t) / 57; if (a > 1) this.ult = null; else { const b = h * (this.tall ? 0.09 : 0.13); c.fillStyle = '#11101e'; c.fillRect(0, 0, w, b); c.fillRect(0, h - b, w, b); this.#text(this.ult.name, w * 0.94 + Math.max(0, 1 - a * 5) * 60 * u, h - b - 34 * u, (this.tall ? 74 : 98) * u, { align: 'right', font: SERIF, alpha: a * 6, max: w * 0.88 }); } }
    if (this.big) { const k = this.t - this.big.t, a = Math.min(k / 10, (this.big.ticks - k) / 14); if (a <= 0 && k > 1) this.big = null; else { const y = h * (s.phase === 'over' ? 0.8 : 0.44); this.#text(this.big.text, w / 2, y, (this.tall ? 96 : 128) * u, { align: 'center', font: SERIF, alpha: a, max: w * 0.92 }); this.#text(this.big.small, w / 2, y + 48 * u, 30 * u, { align: 'center', alpha: a, max: w * 0.9 }); } }
  }
}
