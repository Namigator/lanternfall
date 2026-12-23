// The list of open rooms. The room server has no directory and accepts only real connection requests, so a listed room takes one of a
// few fixed names, and looking means requesting a connection to each and seeing which answer. The answer comes through the room server,
// so the list also works between networks that can't connect to each other. The group a name belongs to says what kind of room it is.
// Interface: new Finder(onRooms) · close(). onRooms(rooms, ready, error); a room is {code, locked, auto, age in seconds}. Hosts ignore requests labelled LOOK.
import '../../vendor/peerjs.min.js';
import { PREFIX, ROOM_NAMES, ASK_MS, ANSWER_MS } from '../data/network.js';

export const LOOK = 'look';
const ALL = Object.entries(ROOM_NAMES).flatMap(([kind, names]) => names.map(code => ({ code, locked: kind === 'locked', auto: kind === 'auto' })));

export class Finder {
  constructor(onRooms) {
    this.onRooms = onRooms; this.since = new Map(); this.asked = []; this.rounds = 0;
    const p = this.peer = new window.Peer(undefined, { debug: 0, config: { iceServers: [] } }); // Only the answer matters, not a working link.
    p.on('open', () => this.#ask());
    // Every name nobody uses comes back as "peer-unavailable"; that is the normal answer here.
    p.on('error', e => { if (e.type !== 'peer-unavailable' && !this.closed && !this.rounds) this.onRooms([], true, 'Can\'t reach the room server. Check your internet connection.'); });
    p.on('disconnected', () => { clearTimeout(this.timer); setTimeout(() => { if (!this.closed && !p.destroyed && p.disconnected) p.reconnect(); }, 1500); });
  }
  close() { this.closed = true; clearTimeout(this.timer); clearInterval(this.watch); this.peer.destroy(); }
  #ask() {
    if (this.closed) return;
    clearInterval(this.watch); const start = Date.now(), here = new Set();
    this.asked = ALL.map(room => ({ room, link: this.peer.connect(PREFIX + room.code, { label: LOOK, serialization: 'json' }) })).filter(a => a.link);
    this.watch = setInterval(() => {
      for (const { room, link } of this.asked) if (link.peerConnection?.remoteDescription) here.add(room);
      const over = Date.now() - start > ANSWER_MS; if (!over) return;
      clearInterval(this.watch); this.asked.forEach(a => a.link.close()); this.rounds++;
      for (const r of ALL) if (!here.has(r)) this.since.delete(r.code); else if (!this.since.has(r.code)) this.since.set(r.code, start);
      this.onRooms([...here].map(r => ({ ...r, age: Math.round((Date.now() - this.since.get(r.code)) / 1000) })), true);
    }, 150);
    clearTimeout(this.timer); this.timer = setTimeout(() => this.#ask(), ASK_MS);
  }
}
