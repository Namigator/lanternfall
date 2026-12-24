// A recorded match: two fighters and both players' inputs, from which the rules rebuild the whole fight. No drawing here, so tests can run it.
// Interface: new Recorder({a, b, names, side, online}) · add(inA, inB) · finish() -> record or null · check(record) -> {ok, ticks, winner} · parse(text) -> record, throws a readable Error
// · new ReplayMatch(record, side, onEvents): plays like the matches in match.js, plus seek(tick), length, yawOf(side) · cleanName(text).
import { createMatch, step, checksum } from '../sim/sim.js';
import { FIGHTERS, RULES } from '../data/fighters.js';
import { BUILD } from '../data/network.js';

const KIND = 'lanternfall-match', LONGEST = 60 * 60 * 10, AFTER = 200;

export const cleanName = t => [...String(t ?? '').normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 16).join('').trim();

/** Runs of equal inputs, in base 36: "bits" or "bits.count". */
const pack = list => { const out = []; for (let i = 0; i < list.length;) { let n = 1; while (list[i + n] === list[i]) n++; out.push(n > 1 ? `${list[i].toString(36)}.${n.toString(36)}` : list[i].toString(36)); i += n; } return out.join(','); };
export function unpack(text) {
  const out = [];
  for (const run of String(text).split(',')) { const [v, n = '1'] = run.split('.'), bits = parseInt(v, 36), k = parseInt(n, 36); if (!(bits >= 0 && k > 0) || out.length + k > LONGEST) throw new Error('This match file is damaged.'); for (let i = 0; i < k; i++) out.push(bits); }
  return out;
}

export class Recorder {
  constructor({ a, b, names, side = 0, online = false }) { Object.assign(this, { a, b, names, side, online }); this.in = [[], []]; }
  add(inA, inB) { if (this.in[0].length < LONGEST) { this.in[0].push(inA); this.in[1].push(inB); } }
  finish() {
    const rec = { kind: KIND, rules: RULES.version, build: BUILD, at: new Date().toISOString(), a: this.a, b: this.b, names: this.names, side: this.side, online: this.online, in: this.in.map(pack) }, r = check(rec);
    if (!r.over) return null;
    rec.in = this.in.map(l => pack(l.slice(0, r.ticks)));
    return { ...rec, winner: r.winner, ticks: r.ticks, sum: r.sum };
  }
}

/** Plays the record through the rules without drawing. */
export function check(rec) {
  const [x, y] = rec.in.map(unpack), s = createMatch(rec.a, rec.b); let ko = 0;
  for (let t = 0; t < x.length + AFTER && s.phase !== 'over'; t++) { step(s, x[t] ?? 0, y[t] ?? 0); for (const e of s.events) if (e.k === 'ko' && !ko) ko = s.tick; }
  const sum = checksum(s); return { over: s.phase === 'over', ticks: s.tick, winner: s.matchWinner, sum, ko, ok: s.phase === 'over' && (rec.sum === undefined || rec.sum === sum) };
}

export function parse(text) {
  let r; try { r = JSON.parse(text); } catch { throw new Error('That is not a Lanternfall match file.'); }
  if (r?.kind !== KIND || !Array.isArray(r.in) || r.in.length !== 2 || !Object.hasOwn(FIGHTERS, r.a) || !Object.hasOwn(FIGHTERS, r.b)) throw new Error('That is not a Lanternfall match file.');
  if (r.rules !== RULES.version) throw new Error(`That match was played with ${r.rules < RULES.version ? 'older' : 'newer'} rules, so this version can't replay it.`);
  const rec = { kind: KIND, rules: r.rules, build: Number(r.build) || 0, at: isNaN(Date.parse(r.at)) ? new Date().toISOString() : new Date(r.at).toISOString(), a: r.a, b: r.b, names: [0, 1].map(i => cleanName(r.names?.[i]) || `Player ${i + 1}`), side: r.side ? 1 : 0, online: !!r.online, in: r.in.map(String), sum: Number(r.sum) }, c = check(rec);
  if (!c.ok) throw new Error('This match file is damaged.');
  return { ...rec, winner: c.winner, ticks: c.ticks };
}

const turn = a => Math.atan2(Math.sin(a), Math.cos(a));
export class ReplayMatch {
  constructor(rec, side = 0, onEvents = () => {}) { this.record = rec; this.side = side; this.online = false; this.replay = true; this.onEvents = onEvents; this.names = rec.names; this.in = rec.in.map(unpack); this.length = rec.ticks; this.seek(0); }
  /** The rules only run forward, so going back means starting over without drawing. */
  seek(tick) { this.state = createMatch(this.record.a, this.record.b); this.yaw = [null, null]; while (this.state.tick < tick) this.#step(); this.state.events = []; }
  #step() {
    const t = this.state.tick, ins = this.in.map(l => l[t] ?? 0);
    // The player's own look direction, held to where the opponent stays in the picture: a viewer can't turn to look, and on phones the direction jumps between stick and opponent.
    if (t < this.in[0].length) ins.forEach((bits, i) => { const me = this.state.f[i], foe = this.state.f[1 - i], x = foe.x - me.x, z = foe.z - me.z, near = Math.hypot(x, z), at = Math.atan2(x, z), off = turn(((bits >> 11) & 255) / 128 * Math.PI - at), to = at + Math.max(-0.42, Math.min(0.42, off)); this.yaw[i] ??= to; this.yaw[i] += turn(to - this.yaw[i]) * 0.09 * Math.min(1, 0.25 + near / 4); });
    step(this.state, ...ins);
  }
  yawOf(side) { return this.yaw[side] ?? 0; }
  tick() { this.#step(); if (this.state.events.length) this.onEvents(this.state.events); return 1; }
}
