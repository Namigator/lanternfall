// A running fight behind one interface, whoever the opponent is.
// Interface: tick(input) -> 1 if a tick ran · state · side · online · onEvents(events) · onCancel(key) · onDesync().
import { createMatch, step } from '../sim/sim.js';
import { createBot } from '../sim/bot.js';
import { Rollback } from '../net/rollback.js';

export class BotMatch {
  constructor({ a, b, level = 1, auto = false, seed = 1, onEvents }) {
    this.state = createMatch(a, b); this.side = 0; this.online = false; this.onEvents = onEvents;
    this.bot = createBot(level, seed * 7919 + 3); this.auto = auto ? createBot(level, seed * 104729 + 11) : null;
  }
  tick(input) {
    const mine = this.auto ? this.auto(this.state, 0) : input;
    step(this.state, mine, this.bot(this.state, 1));
    if (this.state.events.length) this.onEvents(this.state.events);
    return 1;
  }
}

export class NetMatch {
  constructor({ a, b, side, nonce, send, onEvents, onCancel, onDesync }) {
    this.side = side; this.online = true; this.nonce = nonce;
    this.net = new Rollback({ state: createMatch(a, b), side, delay: 2, send: m => send({ ...m, m: nonce }), onEvents, onCancel, onDesync });
  }
  get state() { return this.net.state; }
  get stalled() { return this.net.stalled; }
  /** Packets of an earlier fight can still arrive after a rematch. */
  receive(m) { if (m.m === this.nonce) this.net.receive(m); }
  tick(input) { return this.net.advance(input); }
}
