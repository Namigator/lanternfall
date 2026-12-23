// The list of open rooms. The room server has no directory and accepts only real connection requests, so a listed room takes one of a
// few fixed names, and looking means requesting a connection to each and seeing which answer. The answer comes through the room server,
// so the list also works between networks that can't connect to each other. The group a name belongs to says what kind of room it is.
// Interface: new Finder(onRooms, ownCode) · close() · answerLook(link) for hosts. onRooms(rooms, ready, error); a room is {code, locked, auto, age in seconds}. Hosts ignore requests labelled LOOK.
import '../../vendor/peerjs.min.js';
import { PREFIX, ROOM_NAMES, ASK_MS, ANSWER_MS } from '../data/network.js';

export const LOOK = 'look';
const ALL = Object.entries(ROOM_NAMES).flatMap(([kind, names]) => names.map(code => ({ code, locked: kind === 'locked', auto: kind === 'auto' })));

/** Host side: answer, but without sending network addresses or using the relay. The answer alone says the room is open. */
export function answerLook(link) {
  const pc = link.peerConnection; if (pc) { pc.onicecandidate = null; try { pc.setConfiguration({ iceServers: [], iceTransportPolicy: 'relay' }); } catch {} }
  link.on('error', () => {}); setTimeout(() => link.close(), 4000);
}

export class Finder {
  /** `skip()` gives the code of our own room, which needs no asking. */
  constructor(onRooms, skip = () => '') {
    this.onRooms = onRooms; this.skip = skip; this.since = new Map(); this.missed = new Map(); this.asked = []; this.rounds = 0;
    // "relay" without a relay finds no addresses, so each request is one message. Sending every address of every request got us thrown off the room server.
    const p = this.peer = new window.Peer(undefined, { debug: 0, config: { iceServers: [], iceTransportPolicy: 'relay' } });
    p.on('open', () => this.#ask());
    // Every name nobody uses comes back as "peer-unavailable"; that is the normal answer here.
    p.on('error', e => { if (e.type !== 'peer-unavailable' && !this.closed && !this.rounds) this.onRooms([], true, 'Can\'t reach the room server. Check your internet connection.'); });
    p.on('disconnected', () => { this.#stop(); setTimeout(() => { if (!this.closed && !p.destroyed && p.disconnected) p.reconnect(); }, 1500); });
  }
  close() { this.closed = true; this.#stop(); this.peer.destroy(); }
  #stop() { clearTimeout(this.timer); clearTimeout(this.end); clearInterval(this.drip); this.asked.forEach(l => l.close()); this.asked = []; }
  #ask() {
    if (this.closed) return;
    this.#stop(); const here = new Set(), start = Date.now(), todo = ALL.filter(r => r.code !== this.skip());
    this.drip = setInterval(() => {
      const room = todo.shift(); if (!room) return clearInterval(this.drip);
      const link = this.peer.connect(PREFIX + room.code, { label: LOOK, serialization: 'json' }); if (!link) return;
      this.asked.push(link); link.on('error', () => {}); link.peerConnection?.addEventListener('signalingstatechange', e => { if (e.target.remoteDescription) here.add(room.code); });
    }, 60);
    this.end = setTimeout(() => {
      this.#stop(); this.rounds++;
      // One missed answer is not proof that a room closed.
      for (const { code } of ALL) { const miss = here.has(code) ? 0 : (this.missed.get(code) ?? 1) + 1; this.missed.set(code, miss); if (miss > 1) this.since.delete(code); else if (!this.since.has(code)) this.since.set(code, start); }
      this.timer = setTimeout(() => this.#ask(), ASK_MS - ANSWER_MS);
      this.onRooms(ALL.filter(r => this.since.has(r.code) && r.code !== this.skip()).map(r => ({ ...r, age: Math.round((Date.now() - this.since.get(r.code)) / 1000) })), true);
    }, ANSWER_MS);
  }
}
