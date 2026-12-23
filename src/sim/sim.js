// Combat rules: a pure 60 Hz step over plain data. No rendering, audio, clock or randomness.
// Interface: createMatch(idA, idB) -> state · step(state, inputA, inputB) (mutates; fills state.events) · clone(state) · checksum(state).
// Only + - * / and Math.sqrt are used on state: those are exact in every browser, so both players compute the same fight.
import { FIGHTERS, RULES as R } from '../data/fighters.js';

export const BTN = { FWD: 1, BACK: 2, LEFT: 4, RIGHT: 8, LIGHT: 16, GUARD: 32, DODGE: 64, Q: 128, E: 256, R: 512, ULT: 1024 };
// Bits 11-18 of an input hold where the player looks, in 256 steps. The table is rounded so every browser has the same numbers.
const AIM = Array.from({ length: 256 }, (_, i) => [Math.sin(i / 128 * Math.PI), Math.cos(i / 128 * Math.PI)].map(v => Math.round(v * 1e6) / 1e6));
export const aimBits = (x, z) => (Math.round(Math.atan2(x, z) / Math.PI * 128) & 255) << 11;
const aimOf = input => AIM[(input >> 11) & 255];
const PRESS = [[BTN.ULT, 'f'], [BTN.DODGE, 'dodge'], [BTN.Q, 'q'], [BTN.E, 'e'], [BTN.R, 'r'], [BTN.LIGHT, 'light']];
const SLOT = { q: 0, e: 1, r: 2 };

const spawn = (id, side) => ({
  id, x: 0, z: side ? 3.6 : -3.6, y: 0, vx: 0, vz: 0, fx: 0, fz: side ? -1 : 1, hp: FIGHTERS[id].hp, meter: 0, stamina: R.stamina, wins: 0,
  act: 'idle', t: 0, mx: 0, mz: 0, safe: 0, stun: 0, buf: '', bufT: 0, held: 0, cd: [0, 0, 0], guardT: 0, guardGap: 99, combo: 0, comboDmg: 0,
  dashT: 0, dashV: 0, dx: 0, dz: 0, stop: 0, leapT: 0, leapN: 0, lx: 0, lz: 0, ward: 0, stack: 0, edge: 0, skin: 0, slow: 0, burn: 0, hitMask: 0, saved: 0, locked: 0, casts: 0, stacked: -1,
  chill: 0, chillT: 0, frozen: 0, root: 0, lift: 0, liftN: 0, soak: 0, vamp: 0, aura: 0, shield: 0, grace: 0,
});

export function createMatch(a, b) {
  return { tick: 0, phase: 'intro', phaseT: 0, clock: R.roundTicks, round: 1, freeze: 0, winner: -1, matchWinner: -1, f: [spawn(a, 0), spawn(b, 1)], shots: [], zones: [], nextId: 1, last: [0, 0], events: [] };
}
export const clone = s => ({ ...s, f: s.f.map(f => ({ ...f, cd: [...f.cd] })), shots: s.shots.map(o => ({ ...o })), zones: s.zones.map(o => ({ ...o })), last: [...s.last], events: [] });

export function checksum(s) {
  let h = 2166136261;
  const mix = v => { h = Math.imul(h ^ (Math.round(v * 1000) | 0), 16777619); };
  mix(s.clock); mix(s.f[0].stack * 8 + s.f[1].stack); mix(s.freeze); mix(s.shots.length); mix(s.zones.length); for (const o of s.shots) { mix(o.x); mix(o.z); }
  for (const f of s.f) for (const v of [f.x, f.z, f.fx, f.hp, f.meter, f.stamina, f.t, f.stun, f.wins, f.chill, f.shield, f.root]) mix(v);
  return h >>> 0;
}

const dist = (a, b) => { const x = b.x - a.x, z = b.z - a.z; return Math.sqrt(x * x + z * z); };
const say = (s, k, o) => s.events.push({ k, tick: s.tick, ...o });
const moveOf = f => FIGHTERS[f.id].moves[f.act];
const inside = (r, t) => !!r && t >= r[0] && t < r[1];

/** Faces where the player looks, or the foe if they are close to that line. */
function take(f, foe, input, cone, range) {
  const [x, z] = aimOf(input), d = dist(f, foe) || 1, near = d < range && (x * (foe.x - f.x) + z * (foe.z - f.z)) / d > cone;
  face(f, near ? foe : { x: f.x + x, z: f.z + z }, 1);
}
/** Turns `f` toward the foe; `rate` 1 is instant, less is a limited turn per tick. */
function face(f, foe, rate) {
  const x = foe.x - f.x, z = foe.z - f.z, d = Math.sqrt(x * x + z * z);
  if (d < 0.001) return;
  const nx = f.fx + (x / d - f.fx) * rate, nz = f.fz + (z / d - f.fz) * rate, n = Math.sqrt(nx * nx + nz * nz);
  if (n > 0.001) { f.fx = nx / n; f.fz = nz / n; }
}

function begin(f, act) { f.act = act; f.t = 0; f.ward = 0; f.saved = 0; f.locked = 0; f.hitMask = 0; f.dashT = 0; f.leapT = 0; }

/** Movement keys, relative to where the player looks. */
function wishOf(input) {
  const [ux, uz] = aimOf(input);
  const fwd = (input & BTN.FWD ? 1 : 0) - (input & BTN.BACK ? 1 : 0), right = (input & BTN.RIGHT ? 1 : 0) - (input & BTN.LEFT ? 1 : 0);
  // Screen right, looking along (ux, uz), is (-uz, ux).
  const wx = ux * fwd - uz * right, wz = uz * fwd + ux * right, n = Math.sqrt(wx * wx + wz * wz);
  return n > 0 ? [wx / n, wz / n] : [0, 0];
}

function tryStart(s, i, input, chaining) {
  const f = s.f[i], foe = s.f[1 - i], want = f.buf;
  if (!want) return false;
  const done = () => { f.buf = ''; f.bufT = 0; };
  if (want === 'dodge') {
    if (f.stamina < R.dodgeCost || f.root > 0 || (chaining && f.t < 4)) return false;
    let [wx, wz] = wishOf(input);
    if (!wx && !wz) { wx = -f.fx; wz = -f.fz; }
    done(); begin(f, 'dodge'); f.dx = wx; f.dz = wz; f.stamina -= R.dodgeCost;
    say(s, 'dodge', { who: i });
    return true;
  }
  let act = want;
  if (want === 'light') act = chaining === 'l1' ? 'l2' : chaining === 'l2' ? 'l3' : chaining ? '' : 'l1';
  if (!act) return false;
  const m = FIGHTERS[f.id].moves[act];
  if (act in SLOT && f.cd[SLOT[act]] > 0) return false;
  if (m.ult && f.meter < 100) return false;
  done(); act[0] === 'l' ? FIGHTERS[f.id].lightRange ? take(f, foe, input, R.assistCast, FIGHTERS[f.id].lightRange) : take(f, foe, input, R.assistLight, R.assistRange) : take(f, foe, input, R.assistCast, 99); begin(f, act);
  [f.dx, f.dz] = wishOf(input);
  if (!f.dx && !f.dz) { f.dx = f.fx; f.dz = f.fz; }
  f.casts++;
  if (act in SLOT && FIGHTERS[f.id].stack?.on === 'echo') { f.stack = f.stack >= FIGHTERS[f.id].stack.max ? 1 : f.stack + 1; say(s, 'stack', { who: i, n: f.stack }); }
  if (act in SLOT) f.cd[SLOT[act]] = m.cd;
  if (m.ult) { f.meter = 0; s.freeze = 52; say(s, 'ult', { who: i, name: m.name }); }
  else say(s, 'start', { who: i, act });
  return true;
}

const power = f => { const d = FIGHTERS[f.id]; return (1 + f.stack * (d.stack?.per ?? 0)) * (1 + (d.rage ?? 0) * (1 - Math.max(0, f.hp) / d.hp)); };
const echoing = f => { const st = FIGHTERS[f.id].stack; return st?.on === 'echo' && f.stack === st.max && f.act in SLOT; };
const untouchable = d => d.safe > 0 || d.act === 'down' || d.act === 'ko' || (d.act === 'dodge' && inside(R.dodgeSafe, d.t)) || inside(moveOf(d)?.safe, d.t);
/** True when `who` is knocked out. The Dawnward stands up again the first time. */
function out(s, who) {
  const f = s.f[who], g = FIGHTERS[f.id].grace; if (f.hp >= 1) return false; if (!g || f.grace) return true;
  f.grace = 1; f.hp = g; f.burn = 0; begin(f, 'idle'); f.safe = 60; f.locked = 0; f.combo = 0; f.comboDmg = 0; say(s, 'grace', { who, x: f.x, z: f.z }); return false;
}
function gain(s, i, kind) {
  const f = s.f[i], st = FIGHTERS[f.id].stack;
  if (st?.on !== kind || f.stack >= R.stackMax) return;
  f.stack++; say(s, 'stack', { who: i, n: f.stack });
}
const vxOf = (a, b) => { const d = dist(a, b) || 1; return (a.x - b.x) / d; }, vzOf = (a, b) => { const d = dist(a, b) || 1; return (a.z - b.z) / d; };
/** One stack per cast: the hits after the first do not raise it again. */
function counted(f, e) { const key = e.cast ?? f.casts; if (f.stacked === key) return true; f.stacked = key; return false; }

/** `who` is out: any damage that empties the bar ends the round, whatever dealt it. (vx, vz) is the way they fall. */
function knockout(s, who, vx = 0, vz = 0) {
  const d = s.f[who]; d.hp = 0; begin(d, 'ko'); d.vx = vx * 0.16; d.vz = vz * 0.16; d.burn = 0;
  s.phase = 'ko'; s.phaseT = 0; s.winner = 1 - who; s.f[1 - who].wins += 1; s.freeze = 26; say(s, 'ko', { who });
}

function damage(s, i, e, from, opts = {}) {
  const a = s.f[i], d = s.f[1 - i];
  if (d.act === 'ko' || s.phase !== 'fight') return 'none';
  const m = moveOf(d);
  if (d.ward > 0 && !opts.unblockable) {
    // Dead Beat: the blow is refused and answered, whatever the distance.
    const c = m.events.find(q => q.do === 'counter'); d.ward = 0; d.safe = 30; d.edge = 0; gain(s, 1 - i, 'timing');
    const cut = Math.round(c.dmg * power(d) * (a.skin > 0 ? 0.55 : 1)); a.hp -= cut; begin(a, 'hurt'); a.stun = c.stun; a.locked = 1; a.vx = (vxOf(a, d)) * 0.12; a.vz = (vzOf(a, d)) * 0.12;
    d.meter = Math.min(100, d.meter + cut * R.meterDeal); face(d, a, 1); s.freeze = Math.max(s.freeze, 16);
    say(s, 'counter', { who: 1 - i, dmg: cut, x: a.x, y: 1.2, z: a.z });
    if (out(s, i)) knockout(s, i, vxOf(a, d), vzOf(a, d));
    return 'counter';
  }
  if (untouchable(d)) { if (d.act === 'dodge' && !d.saved) { d.saved = 1; gain(s, 1 - i, 'timing'); say(s, 'perfect', { who: 1 - i }); } else if (!opts.silent) say(s, 'evade', { who: 1 - i }); return 'evade'; }
  const vx = from.x - d.x, vz = from.z - d.z, vd = Math.sqrt(vx * vx + vz * vz) || 1;
  const at = { x: d.x + (vx / vd) * 0.35, y: d.y + 1.15, z: d.z + (vz / vd) * 0.35 };
  if (d.act === 'guard' && (vx * d.fx + vz * d.fz) / vd > R.guardFront && !opts.unblockable) {
    if (d.guardT <= (FIGHTERS[d.id].parry ?? R.parryTicks)) {
      gain(s, 1 - i, 'timing'); gain(s, 1 - i, 'guarded'); if (FIGHTERS[a.id].stack?.on === 'ability') a.stack = 0;
      d.meter = Math.min(100, d.meter + 12); d.stamina = Math.min(R.stamina, d.stamina + 20); s.freeze = Math.max(s.freeze, 10);
      if (a.act !== 'ko' && a.act !== 'down') { begin(a, 'hurt'); a.combo = 0; a.comboDmg = 0; a.stun = opts.silent ? R.parryStunFar : R.parryStun; a.locked = 1; a.vx = -vxOf(d, a) * 0.07; a.vz = -vzOf(d, a) * 0.07; }
      say(s, 'parry', { who: 1 - i, ...at });
      return 'parry';
    }
    d.stamina -= e.dmg * R.guardCost;
    d.hp -= Math.max(1, Math.round(e.dmg * R.guardChip));
    d.vx -= (vx / vd) * (e.push > 0 ? e.push : 0) * 0.6; d.vz -= (vz / vd) * (e.push > 0 ? e.push : 0) * 0.6;
    if (d.stamina <= 0) { d.stamina = 0; begin(d, 'hurt'); d.stun = R.guardBreakStun; d.locked = 1; if (FIGHTERS[d.id].stack?.on === 'guarded') d.stack = 0; say(s, 'break', { who: 1 - i, ...at }); }
    else { gain(s, 1 - i, 'guarded'); say(s, 'block', { who: 1 - i, ...at }); }
    if (out(s, 1 - i)) knockout(s, 1 - i, -vx / vd, -vz / vd);
    return 'block';
  }
  const scale = Math.max(R.comboFloor, 1 - d.combo * R.comboDrop);
  let dmg = e.dmg * scale * power(a);
  if (a.edge > 0 && opts.melee) { dmg += 40; a.edge = 0; }
  if (d.skin > 0) dmg *= 0.55;
  const wet = d.soak > 0, back = FIGHTERS[a.id].backstab && (vx * d.fx + vz * d.fz) / vd < -0.3;
  if (wet) dmg *= R.soakDamage;
  if (back) dmg *= 1 + FIGHTERS[a.id].backstab;
  dmg = Math.round(dmg);
  if (d.shield > 0) {
    const held = Math.min(d.shield, dmg); d.shield -= held; dmg -= held; if (d.shield <= 0) d.aura = 0;
    say(s, 'absorb', { who: 1 - i, dmg: held, ...at }); if (dmg <= 0) return 'block';
  }
  d.hp -= dmg; d.combo += 1; d.comboDmg += dmg;
  a.meter = Math.min(100, a.meter + dmg * R.meterDeal * (opts.silent && FIGHTERS[a.id].machines ? 2 : 1)); d.meter = Math.min(100, d.meter + dmg * R.meterTake);
  if (!opts.melee && e.stun && !counted(a, e)) gain(s, i, 'ability');
  const leech = (e.leech ?? 0) + (a.vamp > 0 ? R.vampShare : 0); if (leech) a.hp = Math.min(FIGHTERS[a.id].hp, a.hp + Math.round(dmg * leech));
  if (e.burn) d.burn = e.burn * 60;
  if (e.slow) d.slow = Math.max(d.slow, e.slow === 1 ? 30 : e.slow);
  if (e.soak) d.soak = e.soak;
  const armored = d.skin > 0 || d.shield > 0 || inside(m?.armor, d.t);
  say(s, 'hit', { who: 1 - i, by: i, dmg, heavy: e.heavy ? 1 : 0, back: back ? 1 : 0, combo: d.combo, quiet: e.stun ? 0 : 1, ...at });
  if (e.stun) s.freeze = Math.max(s.freeze, e.heavy ? 8 : 4);
  if (out(s, 1 - i)) { knockout(s, 1 - i, -vx / vd, -vz / vd); return 'hit'; }
  if (d.safe > 0) return 'hit'; // Just saved by Second Dawn.
  if (e.root && !armored) { d.root = e.root; say(s, 'root', { who: 1 - i }); }
  if (e.chill && !d.frozen) {
    d.chill += e.chill; d.chillT = R.chillTicks;
    if (d.chill >= R.chillFull) {
      d.chill = 0; if (!armored) { begin(d, 'hurt'); d.stun = d.frozen = R.freezeTicks; d.locked = 1; d.vx = d.vz = 0; d.y = 0; d.lift = 0; say(s, 'freeze', { who: 1 - i, x: d.x, z: d.z }); return 'hit'; }
    }
  }
  if (!e.stun || armored) return 'hit';
  if (e.pull > 1) { const gap = Math.max(0, dist(a, d) - e.pull); d.vx = (a.x - d.x) / (dist(a, d) || 1) * gap * 0.13; d.vz = (a.z - d.z) / (dist(a, d) || 1) * gap * 0.13; }
  else if (e.pull) { d.vx = (vx / vd) * e.pull * Math.min(1, vd); d.vz = (vz / vd) * e.pull * Math.min(1, vd); }
  else { const k = (e.push ?? 0) * (wet ? R.soakPush : 1); d.vx = -(vx / vd) * k; d.vz = -(vz / vd) * k; }
  if (e.down || d.combo >= R.comboDown) { begin(d, 'down'); d.stun = R.downTicks; } else {
    const left = d.locked ? d.stun : 0, stun = Math.round(e.stun * R.stunScale * Math.max(R.stunFloor, 1 - (d.combo - 1) * R.stunDrop));
    begin(d, 'hurt'); d.stun = Math.max(left, stun); d.locked = left > stun ? 1 : 0;
  }
  d.y = 0; d.lift = 0; if (e.lift && d.act === 'hurt') d.lift = d.liftN = e.lift;
  return 'hit';
}

function reaches(a, d, e) {
  const x = d.x - a.x, z = d.z - a.z, n = Math.sqrt(x * x + z * z), along = x * a.fx + z * a.fz;
  if (e.shape === 'circle') return n <= e.radius + R.bodyRadius;
  if (e.shape === 'line') { const side = Math.abs(x * a.fz - z * a.fx); return along > -0.6 && along <= e.len + R.bodyRadius && side <= e.width + R.bodyRadius; }
  return n <= e.range + R.bodyRadius && (n < 0.9 || along / n >= e.cos);
}

function fire(s, i, e) {
  const f = s.f[i], foe = s.f[1 - i];
  if (e.do === 'hit') { if (reaches(f, foe, e)) damage(s, i, e, f, { melee: f.act[0] === 'l' }); else say(s, 'whiff', { who: i }); }
  else if (e.do === 'move') { f.dashT = e.ticks; f.dashV = e.speed; f.stop = e.stop ?? 0; if (e.dir === 'foe') face(f, foe, 1); if (e.dir !== 'input') { const k = e.dir === 'back' ? -1 : 1; f.dx = f.fx * k; f.dz = f.fz * k; } }
  else if (e.do === 'leap') {
    const d = dist(f, foe), ahead = ((foe.x - f.x) * f.fx + (foe.z - f.z) * f.fz) / (d || 1) > 0.9, go = ahead ? Math.min(e.max, Math.max(0, d - 1)) : e.max * 0.7;
    f.leapT = f.leapN = e.ticks; f.lx = f.fx * go / e.ticks; f.lz = f.fz * go / e.ticks;
  } else if (e.do === 'pay') f.hp = Math.max(1, f.hp - e.hp);
  else if (e.do === 'heal') { f.hp = Math.min(FIGHTERS[f.id].hp, f.hp + e.hp); say(s, 'heal', { who: i, hp: e.hp, x: f.x, y: 1.6, z: f.z }); }
  else if (e.do === 'shield') { f.shield = e.hp; f.aura = e.ticks; say(s, 'buff', { who: i, kind: 'aura' }); }
  else if (e.do === 'blink') { say(s, 'blink', { who: i, x: f.x, z: f.z }); f.x += f.dx * e.dist; f.z += f.dz * e.dist; clampArena(f); }
  else if (e.do === 'swap') {
    if (!reaches(f, foe, { shape: 'line', len: e.len, width: e.width }) || untouchable(foe)) return say(s, 'whiff', { who: i });
    const x = f.x, z = f.z; f.x = foe.x; f.z = foe.z; foe.x = x; foe.z = z; foe.vx = foe.vz = 0;
    // Facing away from where he now is.
    face(f, foe, 1); foe.fx = f.fx; foe.fz = f.fz; if (!foe.skin && !foe.shield && !foe.locked) { begin(foe, 'hurt'); foe.stun = 22; } say(s, 'swap', { who: i }); say(s, 'turn', { who: i });
  } else if (e.do === 'flit') { if (dist(f, foe) > e.len) return; f.x = foe.x + e.off[0]; f.z = foe.z + e.off[1]; clampArena(f); face(f, foe, 1); say(s, 'turn', { who: i }); }
  else if (e.do === 'behind') { if (e.len && dist(f, foe) > e.len) return; f.x = foe.x - foe.fx * e.dist; f.z = foe.z - foe.fz * e.dist; clampArena(f); face(f, foe, 1); say(s, 'turn', { who: i }); }
  else if (e.do === 'counter') f.ward = e.ticks;
  else if (e.do === 'buff') { f[e.kind] = e.ticks; say(s, 'buff', { who: i, kind: e.kind }); }
  else if (e.do === 'fx') say(s, 'fx', { who: i, fx: e.fx, mode: e.at0 ?? 'aim', x: f.x, z: f.z, dx: e.at0 === 'input' ? f.dx : f.fx, dz: e.at0 === 'input' ? f.dz : f.fz });
  else if (e.do === 'shoot') {
    const [c, n] = e.angle ?? [1, 0], go = (c, n, share) => shoot(s, i, e, f.x + f.fx * 0.5, f.z + f.fz * 0.5, f.fx * c - f.fz * n, f.fz * c + f.fx * n, share);
    go(c, n, 1); if (echoing(f)) { go(0.955, 0.296, R.echoShare); go(0.955, -0.296, R.echoShare); }
  } else if (e.do === 'zone') {
    const at = e.at0 === 'foe' ? foe : e.at0 === 'ahead' ? { x: f.x + f.fx * e.dist, z: f.z + f.fz * e.dist } : e.at0 === 'last' ? { x: s.last[0], z: s.last[1] } : f;
    s.last = [at.x, at.z];
    if (e.max) { const mine = s.zones.filter(o => o.who === i && o.prop === e.prop); if (mine.length >= e.max) s.zones = s.zones.filter(o => o !== mine[0]); }
    place(s, i, e, at, e.delay, 1); if (echoing(f)) place(s, i, e, at, e.delay + 24, R.echoShare);
  }
}
/** Puts a shot in the air. It keeps every field of its move, so new kinds of hit need no code here. */
function shoot(s, i, e, x, z, dx, dz, share = 1) {
  const o = { push: 0, burn: 0, heavy: 0, ...e, id: s.nextId++, who: i, cast: s.f[i].casts, x, z, dx, dz, t: 0, dmg: e.dmg * share };
  s.shots.push(o); say(s, 'shoot', { who: i, fx: e.fx ?? '', look: e.look ?? '', id: o.id, x, z, dx, dz, roll: e.roll ?? 0 });
}
function place(s, i, e, at, delay, share) {
  const f = s.f[i], o = { push: 0, pull: 0, heavy: 0, down: 0, leech: 0, slow: 0, ...e, id: s.nextId++, who: i, cast: f.casts, x: at.x, z: at.z, t: 0, delay, left: e.count, dmg: e.dmg * share, dx: f.fx, dz: f.fz };
  s.zones.push(o); say(s, 'zone', { who: i, fx: e.fx ?? '', id: o.id, x: o.x, z: o.z, dx: f.fx, dz: f.fz, radius: e.radius, delay });
}
/** Gravity: moves the foe a little toward `o`, unless they are dodging or cannot be moved. */
function drag(o, foe) { const d = dist(o, foe); if (d > o.reach || d < 0.15 || untouchable(foe) || foe.skin > 0 || foe.shield > 0) return; const k = Math.min(o.drag, d) / d; foe.x += (o.x - foe.x) * k; foe.z += (o.z - foe.z) * k; clampArena(foe); }

function clampArena(f) { const d = Math.sqrt(f.x * f.x + f.z * f.z); if (d > R.arena) { f.x *= R.arena / d; f.z *= R.arena / d; } }

function stepFighter(s, i, input) {
  const f = s.f[i], foe = s.f[1 - i], def = FIGHTERS[f.id];
  for (const k of ['ward', 'edge', 'skin', 'slow', 'safe', 'bufT', 'frozen', 'root', 'soak', 'vamp', 'chillT', 'aura']) if (f[k] > 0) f[k]--;
  if (!f.bufT) f.buf = '';
  if (!f.aura) f.shield = 0;
  if (!f.chillT) f.chill = 0;
  for (let k = 0; k < 3; k++) if (f.cd[k] > 0) f.cd[k]--;
  if (f.burn > 0 && s.phase === 'fight') { f.burn--; if (f.burn % 30 === 0) { f.hp -= 8; say(s, 'burn', { who: i, dmg: 8, x: f.x, y: 1.3, z: f.z }); if (out(s, i)) knockout(s, i); } }
  if (f.act !== 'guard' && f.act !== 'dodge') f.stamina = Math.min(R.stamina, f.stamina + R.staminaRegen);
  f.t++; f.guardGap++;
  let vx = 0, vz = 0;
  const [wx, wz] = wishOf(input), free = () => f.act === 'idle' || f.act === 'run' || f.act === 'guard';
  if (f.act === 'hurt' && !f.locked && f.buf === 'dodge' && f.t >= R.escapeAfter && f.stamina >= R.escapeCost) {
    begin(f, 'dodge'); f.buf = ''; f.bufT = 0; f.stamina -= R.escapeCost; f.safe = R.escapeSafe; f.combo = 0; f.comboDmg = 0; f.vx = 0; f.vz = 0;
    f.dx = wx || wz ? wx : vxOf(f, foe); f.dz = wx || wz ? wz : vzOf(f, foe); say(s, 'escape', { who: i });
  } else if (f.act === 'hurt' || f.act === 'down') {
    if (--f.stun <= 0) { if (f.act === 'down') f.safe = R.riseSafe; begin(f, 'idle'); f.combo = 0; f.comboDmg = 0; }
  } else if (f.act === 'dodge') {
    const k = 1 - f.t / R.dodgeTicks; vx = f.dx * R.dodgeSpeed * (0.35 + k); vz = f.dz * R.dodgeSpeed * (0.35 + k);
    if (f.t >= R.dodgeTicks) begin(f, 'idle');
  } else if (!free()) {
    const m = def.moves[f.act];
    if (m) {
      if (m.turn && f.t < (m.turnUntil ?? 999)) { const [x, z] = aimOf(input); face(f, { x: f.x + x, z: f.z + z }, m.turn); }
      if (m.drift) { vx = wx * m.drift; vz = wz * m.drift; }
      for (const e of m.events) if (e.at === f.t - 1) fire(s, i, e);
      if (f.act in def.moves) {
        if (f.t >= (m.chain ?? 999) && f.buf) tryStart(s, i, input, f.act);
        if (f.act in def.moves && f.t >= m.total) begin(f, 'idle');
      }
    }
  }
  if (free() && s.phase === 'fight') {
    f.combo = 0; f.comboDmg = 0;
    if (!tryStart(s, i, input, '')) {
      if (input & BTN.GUARD) {
        if (f.act !== 'guard') { begin(f, 'guard'); f.guardT = f.guardGap >= R.parryGap ? 0 : R.parryTicks + 1; } else f.guardT++;
        f.guardGap = 0; { const [x, z] = aimOf(input); face(f, { x: f.x + x, z: f.z + z }, 0.5); }
        if (!f.root) { vx = wx * def.speed * 0.4; vz = wz * def.speed * 0.4; }
      } else {
        const v = f.root > 0 ? 0 : def.speed * (f.slow > 0 ? 0.6 : 1 - f.chill * 0.1);
        vx = wx * v; vz = wz * v;
        const run = wx || wz ? 'run' : 'idle';
        if (f.act !== run) begin(f, run);
        if (run === 'run') face(f, { x: f.x + wx, z: f.z + wz }, R.turnRate);
      }
    }
  }
  if (f.dashT > 0) { f.dashT--; if (!f.stop || dist(f, foe) > f.stop || (foe.x - f.x) * f.dx + (foe.z - f.z) * f.dz < 0) { vx += f.dx * f.dashV; vz += f.dz * f.dashV; } }
  if (f.leapT > 0) { f.leapT--; vx += f.lx; vz += f.lz; const u = 1 - f.leapT / f.leapN; f.y = 4 * 2.3 * u * (1 - u); }
  else if (f.lift > 0 && f.act === 'hurt') { f.lift--; const u = 1 - f.lift / f.liftN; f.y = 4 * 1.1 * u * (1 - u); } else { f.lift = 0; f.y = 0; }
  f.mx += (vx - f.mx) * 0.35; f.mz += (vz - f.mz) * 0.35; // Smoothed walk velocity, read by the animation.
  f.x += vx + f.vx; f.z += vz + f.vz; f.vx *= 0.88; f.vz *= 0.88;
  clampArena(f);
}

function separate(s) {
  const [a, b] = s.f, pass = f => f.y > 0.3 || f.dashV > 0.3 && f.dashT > 0 || inside(moveOf(f)?.hide, f.t) || f.act === 'down' || f.act === 'ko';
  if (pass(a) || pass(b)) return;
  const x = b.x - a.x, z = b.z - a.z, d = Math.sqrt(x * x + z * z), min = R.bodyRadius * 2;
  if (d >= min) return;
  const nx = d > 0.001 ? x / d : 0, nz = d > 0.001 ? z / d : 1, k = (min - d) / 2;
  a.x -= nx * k; a.z -= nz * k; b.x += nx * k; b.z += nz * k; clampArena(a); clampArena(b);
}

function newRound(s) {
  const wins = s.f.map(f => f.wins), meter = s.f.map(f => f.meter);
  s.f = s.f.map((f, i) => ({ ...spawn(f.id, i), wins: wins[i], meter: Math.min(60, meter[i]), casts: f.casts }));
  s.shots = []; s.zones = []; s.phase = 'intro'; s.phaseT = 0; s.clock = R.roundTicks; s.round++; s.winner = -1; s.freeze = 0;
  say(s, 'round', { round: s.round });
}

export function step(s, inA, inB) {
  s.events = []; s.tick++;
  [inA, inB].forEach((input, i) => {
    const f = s.f[i], fresh = input & ~f.held; f.held = input;
    for (const [bit, name] of PRESS) if (fresh & bit) { f.buf = name; f.bufT = R.bufferTicks; break; }
  });
  if (s.freeze > 0) { s.freeze--; return s; }
  s.phaseT++;
  if (s.phase === 'intro') { if (s.phaseT >= R.introTicks) { s.phase = 'fight'; s.phaseT = 0; say(s, 'go', {}); } }
  else if (s.phase === 'fight') {
    if (--s.clock <= 0) {
      const p = s.f.map(f => f.hp / FIGHTERS[f.id].hp);
      s.winner = p[0] === p[1] ? -1 : p[0] > p[1] ? 0 : 1;
      if (s.winner >= 0) s.f[s.winner].wins++; else { s.f[0].wins++; s.f[1].wins++; }
      s.phase = 'ko'; s.phaseT = 0; say(s, 'time', {});
    }
  } else if (s.phase === 'ko' && s.phaseT >= R.koTicks) {
    const [a, b] = s.f;
    if (Math.max(a.wins, b.wins) >= R.roundsToWin) { s.phase = 'over'; s.phaseT = 0; s.matchWinner = a.wins === b.wins ? -1 : a.wins > b.wins ? 0 : 1; say(s, 'match', { winner: s.matchWinner }); }
    else { newRound(s); return s; }
  }
  // Both fighters act from the same moment; who is updated first alternates so neither side wins every trade.
  const first = s.tick & 1, ins = [inA, inB];
  stepFighter(s, first, ins[first]); stepFighter(s, 1 - first, ins[1 - first]);
  separate(s);
  s.shots = s.shots.filter(o => {
    const d = s.f[1 - o.who]; o.t++;
    if (o.home) { const x = d.x - o.x, z = d.z - o.z, n = Math.sqrt(x * x + z * z) || 1, a = o.dx + (x / n - o.dx) * o.home, b = o.dz + (z / n - o.dz) * o.home, m = Math.sqrt(a * a + b * b) || 1; o.dx = a / m; o.dz = b / m; }
    o.x += o.dx * o.speed; o.z += o.dz * o.speed;
    if (o.drag) drag(o, d);
    if (dist(o, d) <= o.radius + R.bodyRadius && d.y < 1.4) {
      if (d.aura > 0 && !untouchable(d)) {
        // Bulwark: straight back at whoever fired it.
        const a = s.f[o.who], n = dist(o, a) || 1; say(s, 'reflect', { who: 1 - o.who, from: o.who, id: o.id, x: o.x, z: o.z });
        o.dx = (a.x - o.x) / n; o.dz = (a.z - o.z) / n; o.who = 1 - o.who; o.t = 0; o.life = Math.max(o.life, 40); o.look = o.look || 'orb'; o.fx = ''; o.blink = 0; return true;
      }
      const r = damage(s, o.who, o.grow ? { ...o, dmg: o.dmg * (1 + Math.min(o.growMax, o.t * o.grow)) } : o, { x: o.x - o.dx, z: o.z - o.dz }, { silent: 1 });
      if (r === 'hit' && o.blink && s.phase === 'fight') { const a = s.f[o.who]; if (a.act !== 'hurt' && a.act !== 'down') { a.x = d.x - d.fx * o.blink; a.z = d.z - d.fz * o.blink; clampArena(a); face(a, d, 1); say(s, 'turn', { who: o.who }); } }
      if (r !== 'evade' && r !== 'none') { say(s, 'shotEnd', { id: o.id, who: o.who, x: o.x, z: o.z, look: o.look ?? '' }); return false; }
    }
    return o.t < o.life;
  });
  s.zones = s.zones.filter(o => {
    const foe = s.f[1 - o.who], own = s.f[o.who]; o.t++;
    if (o.drag && o.t > 8) drag(o, foe);
    if (o.trap) {
      if (o.t < o.delay) return true;
      if (dist(o, foe) > o.trap + R.bodyRadius || foe.y > 0.6 || untouchable(foe) || s.phase !== 'fight') return o.t < o.life;
      damage(s, o.who, o, o, { silent: 1, unblockable: 1 }); say(s, 'zoneHit', { id: o.id, who: o.who, x: o.x, z: o.z, heavy: o.heavy, prop: o.prop }); return false;
    }
    if (o.t < o.delay || (o.t - o.delay) % o.every) return true;
    if (o.fire) {
      const x = foe.x - o.x, z = foe.z - o.z, n = Math.sqrt(x * x + z * z) || 1; o.dx = x / n; o.dz = z / n;
      if (s.phase === 'fight') shoot(s, o.who, o.fire, o.x + o.dx * 0.5, o.z + o.dz * 0.5, o.dx, o.dz);
      return --o.left > 0;
    }
    if (dist(o, foe) <= o.radius + R.bodyRadius) damage(s, o.who, o, o, { silent: 1, unblockable: o.every > 1 });
    if (o.heal && s.phase === 'fight' && dist(o, own) <= o.radius + R.bodyRadius) { own.hp = Math.min(FIGHTERS[own.id].hp, own.hp + o.heal); say(s, 'heal', { who: o.who, hp: o.heal, x: own.x, y: 1.6, z: own.z }); }
    say(s, 'zoneHit', { id: o.id, who: o.who, x: o.x, z: o.z, heavy: o.heavy });
    return --o.left > 0;
  });
  return s;
}
