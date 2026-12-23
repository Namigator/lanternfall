// Finds any opponent: joins an open room without a password, or opens one and waits, and keeps looking meanwhile.
// Interface: new AutoMatch({host(hooks), join(code, hooks), find(onRooms), onRoom(room), onError(text), hooks}) · close().
// `hooks` are the room hooks to use once two players are together; until then this class deals with the room itself.
import { ROOM_NAMES } from '../data/network.js';

const SKIP_MS = 12000, rank = code => { const i = ROOM_NAMES.auto.indexOf(code); return i < 0 ? 99 : i; };

export class AutoMatch {
  constructor(o) { this.o = o; this.skip = new Map(); this.finder = o.find((rooms, ready, error) => error ? this.#stop(() => o.onError(error)) : ready && this.#look(rooms), () => this.mine?.code ?? ''); }
  close() { this.#stop(() => {}); }
  #stop(then) { if (this.done) return; this.done = true; this.finder?.close(); this.mine?.close(); this.going?.close(); then(); }

  #look(rooms) {
    if (this.done || this.going || this.mine?.busy) return;
    const now = Date.now(), mine = this.mine, free = rooms.filter(r => !r.locked && r.code !== mine?.code && !(this.skip.get(r.code) > now));
    // Two searchers who both opened a room would wait for each other for ever, so the one with the later name goes to the other.
    const pick = free.filter(r => !mine || !r.auto || rank(r.code) < rank(mine.code)).sort((a, b) => b.auto - a.auto || b.age - a.age)[0];
    if (pick) this.#go(pick.code); else if (!mine) this.#open();
  }
  #open() {
    const again = () => { if (this.mine === room) this.mine = null; };
    const room = this.mine = this.o.host({ ...this.o.hooks, onCode() {}, onNote() {}, onLink() {}, onOpen: r => this.#met(r), onError: again, onClose: again });
  }
  #go(code) {
    this.mine?.close(); this.mine = null;
    // Taken by someone else, just closed, or on a network that can't reach ours: leave it alone for a while.
    const failed = () => { if (this.going !== room) return; this.going = null; this.skip.set(code, Date.now() + SKIP_MS); };
    const room = this.going = this.o.join(code, { ...this.o.hooks, onNote() {}, onLink() {}, onAsk: () => { failed(); room.close(); }, onOpen: r => this.#met(r), onError: failed, onClose: failed });
  }
  #met(room) {
    if (this.done) return room.close();
    this.done = true; this.finder.close(); if (this.mine && this.mine !== room) this.mine.close();
    room.hooks = this.o.hooks; this.o.onRoom(room);
  }
}
