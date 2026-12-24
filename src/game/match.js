// A running fight behind one interface, whoever the opponent is.
// Interface: tick(input) -> 1 if a tick ran · recorder (see replay.js) · names · state · side · online · onEvents(events) · onCancel(key) · onDesync().
import { createMatch, step } from '../sim/sim.js';
import { createBot } from '../sim/bot.js';
import { Recorder } from './replay.js';
import { Rollback } from '../net/rollback.js';

export class BotMatch {
  constructor({ a, b, name = 'You', level = 1, auto = false, seed = 1, onEvents }) {
    this.names = [name, 'Computer']; this.recorder = new Recorder({ a, b, names: this.names });
    this.state = createMatch(a, b); this.side = 0; this.online = false; this.onEvents = onEvents;
    this.bot = createBot(level, seed * 7919 + 3); this.auto = auto ? createBot(level, seed * 104729 + 11) : null;
  }
  tick(input) {
    const mine = this.auto ? this.auto(this.state, 0) : input;
    const theirs = this.bot(this.state, 1); this.recorder.add(mine, theirs); step(this.state, mine, theirs);
    if (this.state.events.length) this.onEvents(this.state.events);
    return 1;
  }
}

export class NetMatch {
  constructor({ a, b, names, side, nonce, send, onEvents, onCancel, onDesync }) {
    this.side = side; this.online = true; this.nonce = nonce; this.names = names; this.recorder = new Recorder({ a, b, names, side, online: true });
    this.net = new Rollback({ state: createMatch(a, b), side, delay: 2, send: m => send({ ...m, m: nonce }), onEvents, onCancel, onDesync, onFinal: (_t, x, y) => this.recorder.add(x, y) });
  }
  get state() { return this.net.state; }
  get stalled() { return this.net.stalled; }
  /** Packets of an earlier fight can still arrive after a rematch. */
  receive(m) { if (m.m === this.nonce) this.net.receive(m); }
  tick(input) { return this.net.advance(input); }
}
