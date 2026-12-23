// Two-player rooms over WebRTC (PeerJS finds the other player; the fight itself goes directly between the two machines).
// Interface: hostRoom(hooks, {listed, password, auto}) / joinRoom(code, hooks, {tries}) -> room · room.code .side .rtt .busy · send(msg) reliable · fast(msg) unordered · answer(password) · close().
// hooks: onCode(code) · onOpen(room) · onMessage(msg) · onClose(reason) · onError(text) · onLink(up) · onNote(text) · onAsk(wrong) a password is needed. `local: true` swaps in a same-browser channel for tests.
import '../../vendor/peerjs.min.js';
import { RULES } from '../data/fighters.js';
import { BUILD, PREFIX, ROOM_NAMES, OLD_ROOMS, TRY_MS, TRIES, MISSES, SERVER_MS, HOST_MS, GUESSES } from '../data/network.js';
import { LOOK } from './directory.js';
import { ice } from './relay.js';
import { sha256 } from './sha256.js';

const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', SILENCE = 9000;
export const cleanCode = t => t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => LETTERS[b % LETTERS.length]).join('');
const proof = (salt, code, password) => sha256(`${salt}|${code}|${password}`);
const ERRORS = { 'peer-unavailable': 'No room has that code. Check the code, and that their room is still open.', old: 'That room was made with an older game file. Send them your file, then have them create a new room.', network: 'Can\'t reach the room server. Check your internet connection.', 'server-error': 'The room server isn\'t answering. Try again in a minute.', 'socket-error': 'Lost the room server. Check your internet connection.', 'browser-incompatible': 'This browser can\'t connect to other players. Try Chrome, Edge or Firefox.', webrtc: 'Found the room, but your two networks can\'t connect to each other. Try a different network on one side.' };

class Room {
  constructor(side, hooks) { this.side = side; this.hooks = hooks; this.code = ''; this.rtt = 0; this.open = false; this.closed = false; this.heard = 0; }
  _opened() { if (this.open || this.closed) return; this.open = true; this.heard = Date.now(); this.beat = setInterval(() => { if (Date.now() - this.heard > SILENCE) return this._lost('The other player stopped responding.'); this.fast({ t: 'ping', at: performance.now() }); }, 1000); this.send({ t: 'hello', v: RULES.version }); this.hooks.onOpen?.(this); }
  _got(m) {
    if (!m || typeof m !== 'object' || this.closed) return;
    this.heard = Date.now();
    if (m.t === 'ping') return this.fast({ t: 'pong', at: m.at });
    if (m.t === 'pong') { const r = performance.now() - m.at; this.rtt = this.rtt ? this.rtt * 0.7 + r * 0.3 : r; return; }
    if (m.t === 'hello') return m.v === RULES.version ? undefined : this._differs(m.v > RULES.version);
    if (m.t === 'bye') return this._lost('The other player left.');
    if (m.t === 'full') return this._fail('That room already has two players.');
    this.hooks.onMessage?.(m);
  }
  /** Shuts a moment later, so the other side still gets our version and can explain it too. */
  _differs(theyAreNewer) { if (this.closed) return; this.closed = true; clearInterval(this.beat); clearTimeout(this.wait); setTimeout(() => this._shut(), 800); this.hooks.onClose?.(theyAreNewer ? 'The other player has a newer version of the game. Ask them to send you their file.' : 'The other player has an older version of the game. Send them your file.'); }
  _lost(why) { if (this.closed) return; this._end(); this.hooks.onClose?.(why); }
  _fail(why) { if (this.closed) return; this._end(); this.hooks.onError?.(why); }
  _end() { this.closed = true; clearInterval(this.beat); clearTimeout(this.wait); this._shut(); }
  close() { if (this.closed) return; try { this.send({ t: 'bye' }); } catch {} this.closed = true; clearInterval(this.beat); clearTimeout(this.wait); setTimeout(() => this._shut(), 250); }
}

class PeerRoom extends Room {
  send(m) { if (this.main?.open) this.main.send(m); }
  fast(m) { const c = this.quick?.open ? this.quick : this.main; if (c?.open) c.send(m); }
  _shut() { clearTimeout(this.next); this.peer?.destroy(); }
  /** Guest side: both channels of one attempt are up, so say hello and wait for the host to let us in or ask for a password. */
  _wire(c) {
    const gone = why => { if (!this.open) this._missed(c); else if (c === this.main || c === this.quick) this._lost(why); };
    c.on('open', () => {
      if (this.open || !this.tries.includes(c)) return c.close();
      this[c.label] = c; const { main, quick } = this;
      if (main?.open && quick?.open) { clearTimeout(this.next); this.send({ t: 'hello', v: RULES.version, b: BUILD }); this.next = setTimeout(() => this._again(), HOST_MS); }
    });
    c.on('data', m => this._got(m)); c.on('close', () => gone('The other player left.')); c.on('error', () => gone('The connection dropped.'));
  }
  _got(m) {
    if (this.side === 1 && !this.open && !this.closed) {
      if (m?.t === 'hello' && m.v === RULES.version) return this._opened();
      if (m?.t === 'ask') { clearTimeout(this.next); this.salt = String(m.salt); return this.hooks.onAsk?.(!!m.wrong); }
      if (m?.t === 'no') return this._fail('Too many wrong passwords. Ask the other player for the right one.');
    }
    super._got(m);
  }
  /** The password itself never leaves this computer: the host gets a fingerprint that is only good for this one question. */
  answer(password) { this.send({ t: 'key', h: proof(this.salt, this.code, password) }); }

  /** Host side: several people may be at the door, each with their own pair of channels. The first to get in closes it. */
  _knock(c) {
    if (c.label === LOOK) return; // Someone reading the list; they hang up by themselves.
    const id = c.peer, n = c.metadata?.n ?? 0;
    if (this.open || !this.door.has(id) && this.door.size > 7) { c.on('open', () => { if (this.link?.id !== id) c.send({ t: 'full' }); setTimeout(() => c.close(), 400); }); return; }
    let l = this.door.get(id); if (l?.n !== n) this.door.set(id, l = { id, n, guesses: 0, early: [] });
    const here = () => this.door.get(id) === l, gone = why => {
      if (l === this.link) return this._lost(why);
      if (!here()) return; this.door.delete(id); if (!l.hello && !this.open && !this.closed) this.hooks.onNote?.('Someone tried to join, but the connection didn\'t go through. The room is still open.');
    };
    c.on('open', () => { if (this.open || !here()) return c.close(); l[c.label] = c; this._check(l); });
    c.on('data', m => l === this.link ? this._got(m) : here() && this._heard(l, m)); c.on('close', () => gone('The other player left.')); c.on('error', () => gone('The connection dropped.'));
  }
  /** True while someone is being let in. */
  get busy() { return this.open || this.door?.size > 0; }
  _heard(l, m) {
    if (!m || typeof m !== 'object' || this.closed) return;
    if (m.t === 'hello') { l.hello = m; return this._check(l); }
    if (m.t === 'key' && l.salt) { const right = m.h === proof(l.salt, this.code, this.password); l.salt = ''; if (right) return this._accept(l); if (++l.guesses >= GUESSES) return this._refuse(l, { t: 'no' }); setTimeout(() => this._ask(l, true), 500); return; }
    if (l.early.length < 20) l.early.push(m); // Files up to version 6 send their pick without waiting.
  }
  _check(l) {
    if (!l.hello || !l.main?.open || !l.quick?.open || l.asked) return;
    if (l.hello.v !== RULES.version) { this.hooks.onNote?.(`Someone with ${l.hello.v > RULES.version ? 'a newer' : 'an older'} version of the game tried to join. You both need the same one.`); return this._refuse(l, { t: 'hello', v: RULES.version }); }
    if (!this.password) return this._accept(l);
    // Files up to version 6 can't ask for a password. A higher version number makes them say they need the newest file.
    if (!l.hello.b) return this._refuse(l, { t: 'hello', v: RULES.version + 1 });
    l.asked = true; this._ask(l);
  }
  _ask(l, wrong = false) { if (this.open || this.closed || !l.main.open) return; l.salt = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join(''); l.main.send({ t: 'ask', salt: l.salt, wrong }); }
  _refuse(l, m) { if (l.main?.open) l.main.send(m); this.door.delete(l.id); setTimeout(() => { l.main?.close(); l.quick?.close(); }, 900); }
  _accept(l) {
    this.door.delete(l.id); for (const o of [...this.door.values()]) this._refuse(o, { t: 'full' });
    this.link = l; this.main = l.main; this.quick = l.quick; this.peer.disconnect(); /* gives the name back, so the room leaves the list; the link to the guest stays */ this._opened(); for (const m of l.early) this._got(m);
  }
  _peer(id, onOpen) {
    const p = this.peer = new window.Peer(id, { debug: 0, config: { iceServers: ice() } });
    this.wait = setTimeout(() => this._fail(ERRORS['server-error']), SERVER_MS);
    p.on('open', () => { clearTimeout(this.wait); const first = !this.known; this.known = true; this.hooks.onLink?.(true); onOpen(first); });
    p.on('error', e => {
      if (this.open || this.closed) return;
      if (e.type === 'peer-unavailable') return this._absent();
      if (e.type === 'unavailable-id' && !this.known) { clearTimeout(this.wait); return this._host(); }
      // Once the room exists, a lost server link is repaired below: closing the room would kill a code already sent to a friend.
      if (this.known && (this.side === 0 || e.type !== 'webrtc')) return;
      this._fail(ERRORS[e.type] ?? `Couldn't connect (${e.type}).`);
    });
    p.on('disconnected', () => { if (this.open || this.closed || !this.known) return; this.hooks.onLink?.(false); setTimeout(() => { if (!p.destroyed && p.disconnected && !this.closed) p.reconnect(); }, 1500); });
  }

  _host() {
    this.names ??= this.listed ? ROOM_NAMES[this.auto ? 'auto' : this.password ? 'locked' : 'open'].map(n => [Math.random(), n]).sort((x, y) => x[0] - y[0]).map(x => x[1]) : [];
    this.code = this.names.pop() ?? newCode(); this.door = new Map(); this.since = Date.now();
    this._peer(PREFIX + this.code, first => { if (!first) return; if (this.listed && !Object.values(ROOM_NAMES).flat().includes(this.code)) { this.listed = false; this.hooks.onNote?.('The list of open rooms is full, so yours isn\'t shown. Send the code instead.'); } this.hooks.onCode?.(this.code); });
    this.peer.on('connection', c => this._knock(c));
  }
  _join(code, limit = TRIES) { this.code = code; this.limit = limit; this.tries = []; this.n = this.misses = 0; this._peer(undefined, () => this._try()); }
  _try() {
    if (this.open || this.closed) return;
    clearTimeout(this.next); this.absent = false; this.n++;
    const old = this.tries; this.tries = []; this.main = this.quick = null; old.forEach(c => c.close());
    for (const [label, reliable] of [['main', true], ['quick', false]]) { const c = this.peer.connect(PREFIX + this.code, { label, reliable, serialization: 'json', metadata: { n: this.n } }); if (c) { this.tries.push(c); this._wire(c); } }
    this.next = setTimeout(() => this._again(), TRY_MS);
  }
  _again() { if (this.open || this.closed) return; if (this.n >= this.limit) this._fail(ERRORS.webrtc); else this._try(); }
  /** The server knows no such room. The host may be reconnecting, so it is asked once more. */
  _absent() { if (this.side === 0 || this.absent) return; this.absent = true; clearTimeout(this.next); if (++this.misses >= Math.min(MISSES, this.limit)) return this._fail(this.probes?.some(c => c.open || c.peerConnection?.remoteDescription) ? ERRORS.old : ERRORS['peer-unavailable']);
    // Files sent out earlier use other room names. Those can't be joined, but the player can be told why.
    this.probes ??= OLD_ROOMS.map(old => this.peer.connect(old + this.code, { label: 'probe', serialization: 'json' })).filter(Boolean);
    this.next = setTimeout(() => { this.n = 0; this._try(); }, 1500);
  }
  _missed(c) {
    if (this.closed || this.absent || !this.tries.includes(c)) return;
    if (this.salt) return this._lost('That room has closed.');
    clearTimeout(this.next); this.next = setTimeout(() => this._again(), 600);
  }
}

/** Same rules over BroadcastChannel, with optional fake delay, so two tabs can play without the internet. */
class LocalRoom extends Room {
  constructor(side, hooks, code) { super(side, hooks); this.code = code; this.ch = new BroadcastChannel(PREFIX + code); this.ch.onmessage = ({ data }) => { if (data.side === side) return; if (data.hello) { if (side === 0) this.ch.postMessage({ side, welcome: 1 }); this._opened(); } else if (data.welcome) this._opened(); else this._got(data.m); }; }
  send(m) { this.ch.postMessage({ side: this.side, m }); }
  fast(m) { const lag = Number(new URLSearchParams(location.search).get('lag') ?? 0); lag ? setTimeout(() => !this.closed && this.send(m), lag * (0.8 + Math.random() * 0.4)) : this.send(m); }
  _shut() { this.ch.close(); }
}

export function hostRoom(hooks, { local, ...how } = {}) {
  if (local) { const r = new LocalRoom(0, hooks, 'LOCAL'); setTimeout(() => hooks.onCode?.('LOCAL')); return r; }
  const r = Object.assign(new PeerRoom(0, hooks), how); r._host(); return r;
}
export function joinRoom(code, hooks, { local, tries } = {}) {
  if (local) { const r = new LocalRoom(1, hooks, 'LOCAL'); r.ch.postMessage({ side: 1, hello: 1 }); return r; }
  const r = new PeerRoom(1, hooks); r._join(code, tries); return r;
}
