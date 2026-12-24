// Rollback netcode over any message channel: both players run the whole fight, guess the other's buttons, and re-run
// the last few ticks when a guess was wrong. Interface: new Rollback({state, side, delay, send, onEvents, onCancel, onDesync})
// · onFinal(tick, inputA, inputB), once both inputs of a tick are certain · advance(localInput) -> ticks run (0 or 1) · receive(message) · .state .stalled .rollbacks
import { step, clone, checksum } from '../sim/sim.js';

const MAX_AHEAD = 10, KEEP = 40, SAME = 8;
export const eventKey = e => `${e.k}:${e.who ?? ''}:${e.id ?? e.fx ?? e.act ?? e.kind ?? ''}`;

export class Rollback {
  constructor(o) {
    Object.assign(this, { delay: 2, onEvents() {}, onFinal() {}, onCancel() {}, onDesync() {} }, o);
    this.tick = 0; this.inputs = [new Map(), new Map()]; this.saved = new Map(); this.shown = new Map(); this.sums = new Map(); this.orphans = [];
    for (let t = 0; t < this.delay; t++) for (const m of this.inputs) m.set(t, 0);
    this.remoteTick = this.delay - 1; this.remoteAck = this.delay - 1;
    this.lead = 0; this.remoteLead = 0; this.dirty = Infinity; this.rollbacks = 0; this.stalled = 0; this.checkedTo = -1; this.finalTo = -1;
  }
  #remoteAt(t) { const m = this.inputs[1 - this.side]; return m.get(t) ?? m.get(this.remoteTick) ?? 0; }

  receive(m) {
    // Inputs are re-sent until acknowledged, so a lost packet costs nothing.
    m.b.forEach((bits, i) => {
      const t = m.f + i;
      if (t !== this.remoteTick + 1) return;
      const guess = this.#remoteAt(t);
      this.inputs[1 - this.side].set(t, bits); this.remoteTick = t;
      if (t < this.tick && guess !== bits) this.dirty = Math.min(this.dirty, t);
    });
    this.remoteAck = Math.max(this.remoteAck, m.a); this.remoteLead = m.l; this.lead = m.n - this.tick;
    if (m.c) this.#compare(m.c);
  }

  advance(local) {
    if (this.dirty < this.tick) this.#rewind();
    // Wait when too far ahead to guess, and shed a tick now and then when this side's clock runs faster.
    if (this.tick - this.remoteTick > MAX_AHEAD) { this.stalled++; this.#send(); return 0; }
    if ((this.remoteLead - this.lead) / 2 > 1.5 && this.tick % 12 === 0 && !this.skipped) { this.skipped = true; this.#send(); return 0; }
    this.skipped = false; this.stalled = 0;
    this.inputs[this.side].set(this.tick + this.delay, local);
    this.#run(this.tick); this.tick++;
    this.orphans = this.orphans.filter(o => { if (this.tick - o.t <= SAME) return true; this.onCancel(o.key); return false; });
    while (this.finalTo < Math.min(this.remoteTick, this.tick - 1)) { const t = ++this.finalTo; this.onFinal(t, ...this.inputs.map(m => m.get(t) ?? 0)); }
    this.#send(); this.#prune();
    return 1;
  }

  #run(t) {
    this.saved.set(t, clone(this.state));
    const mine = this.inputs[this.side].get(t) ?? 0, theirs = this.#remoteAt(t);
    step(this.state, this.side === 0 ? mine : theirs, this.side === 0 ? theirs : mine);
    const fresh = [];
    this.shown.set(t, this.state.events.map(e => {
      // An orphan is an event already drawn by ticks that were rewound: the same one a few ticks off is not drawn twice.
      const key = eventKey(e), i = this.orphans.findIndex(o => o.key === key && Math.abs(o.t - t) <= SAME);
      if (i >= 0) this.orphans.splice(i, 1); else fresh.push(e);
      return key;
    }));
    this.sums.set(t, checksum(this.state));
    if (fresh.length) this.onEvents(fresh);
  }

  #rewind() {
    const from = this.dirty, to = this.tick, s = this.saved.get(from);
    this.dirty = Infinity;
    if (!s) { this.onDesync(from); return; }
    this.state = clone(s); this.rollbacks++;
    for (let t = from; t < to; t++) for (const key of this.shown.get(t) ?? []) this.orphans.push({ key, t });
    for (let t = from; t < to; t++) this.#run(t);
  }

  /** Compares a tick both sides computed from real (not guessed) inputs. */
  #compare([t, sum]) {
    if (t <= this.checkedTo || t > this.remoteTick || t >= this.tick || this.dirty <= t) return;
    this.checkedTo = t;
    if (this.sums.has(t) && this.sums.get(t) !== sum) this.onDesync(t);
  }

  #send() {
    const mine = this.inputs[this.side], f = this.remoteAck + 1, b = [];
    for (let t = f; mine.has(t); t++) b.push(mine.get(t));
    const sure = Math.min(this.remoteTick, this.tick - 1, this.dirty - 1);
    this.send({ t: 'i', f, b, a: this.remoteTick, n: this.tick, l: this.lead, c: this.sums.has(sure) ? [sure, this.sums.get(sure)] : null });
  }
  #prune() {
    for (const m of [this.saved, this.shown, this.sums]) m.delete(this.tick - KEEP);
    this.inputs[this.side].delete(Math.min(this.tick - KEEP, this.remoteAck)); this.inputs[1 - this.side].delete(this.tick - KEEP);
  }
}
