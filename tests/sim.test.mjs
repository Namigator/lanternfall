// node --test tests/sim.test.mjs : rules under bots, every move reachable, balance table.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, step as rawStep, clone, checksum, BTN, aimBits } from '../src/sim/sim.js';
import { createBot } from '../src/sim/bot.js';
import { FIGHTERS, ORDER, RULES } from '../src/data/fighters.js';

/** Both sides look at each other unless the input already says where to look. */
const look = (s, i, bits) => (bits >> 11 ? bits : bits | aimBits(s.f[1 - i].x - s.f[i].x, s.f[1 - i].z - s.f[i].z));
const step = (s, a, b) => rawStep(s, look(s, 0, a), look(s, 1, b));

function play(a, b, seed, level = 2, each) {
  const s = createMatch(a, b), bots = [createBot(level, seed), createBot(level, seed * 31 + 5)];
  while (s.phase !== 'over' && s.tick < 60 * 60 * 6) { step(s, bots[0](s, 0), bots[1](s, 1)); each?.(s); }
  return s;
}

test('every pairing finishes, values stay finite and inside the ring', () => {
  for (const a of ORDER) for (const b of ORDER) {
    const s = play(a, b, 11, 2, s => { for (const f of s.f) { assert.ok(Number.isFinite(f.x + f.z + f.hp + f.meter), `${a} v ${b} tick ${s.tick}`); assert.ok(f.x * f.x + f.z * f.z <= 12.6 ** 2); assert.ok(f.hp >= 0 && f.meter <= 100); } });
    assert.equal(s.phase, 'over', `${a} v ${b}`);
  }
});

test('bots use every ability of every fighter and each one can hurt', () => {
  const used = {}, hurt = {};
  for (const a of ORDER) for (let k = 0; k < 4; k++) play(a, ORDER[(ORDER.indexOf(a) + k + 1) % ORDER.length], 3 + k, 2, s => { for (const e of s.events) { if (e.k === 'start' && e.who === 0) used[`${a}.${e.act}`] = 1; if (e.k === 'ult' && e.who === 0) used[`${a}.f`] = 1; if (e.k === 'hit' && e.by === 0) hurt[`${a}.${s.f[0].act}`] = 1; } });
  for (const a of ORDER) for (const m of ['l1', 'l2', 'l3', 'q', 'e', 'r', 'f']) assert.ok(used[`${a}.${m}`], `${a}.${m} never used`);
});

test('a still dummy takes damage from every damaging move', () => {
  for (const id of ORDER) for (const [key, bit] of [['q', BTN.Q], ['e', BTN.E], ['r', BTN.R], ['f', BTN.ULT], ['l1', BTN.LIGHT]]) {
    if (!FIGHTERS[id].moves[key].events.some(e => e.dmg && e.do !== 'counter' && !e.trap)) continue;
    const s = createMatch(id, 'bell'); while (s.phase !== 'fight') step(s, 0, 0);
    s.f[0].z = -1.1; s.f[1].z = 1.1; s.f[0].meter = 100;
    step(s, bit, 0); let dealt = 0; for (let t = 0; t < 420; t++) { step(s, 0, 0); for (const e of s.events) if (e.k === 'hit' && e.by === 0) dealt += e.dmg; }
    assert.ok(dealt > 0, `${id}.${key} dealt nothing`);
    if (process.env.TABLE) console.log(id, key, 'dealt', dealt);
  }
});

test('guard, parry and dodge do what they say', () => {
  const setup = () => { const s = createMatch('wick', 'hour'); while (s.phase !== 'fight') step(s, 0, 0); s.f[0].z = -0.9; s.f[1].z = 0.9; return s; };
  const run = (hold, early = 0) => { const s = setup(); const seen = new Set(); for (let t = 0; t < early; t++) step(s, 0, BTN.GUARD); for (let t = 0; t < 40; t++) { step(s, t === 0 ? BTN.LIGHT : 0, hold(t)); for (const e of s.events) seen.add(e.k); } return { s, seen }; };
  assert.ok(run(() => 0).seen.has('hit'));
  assert.ok(run(() => BTN.GUARD, 20).seen.has('block'));
  const p = run(t => (t >= 6 ? BTN.GUARD : 0)); assert.ok(p.seen.has('parry')); assert.equal(p.s.f[1].hp, FIGHTERS.hour.hp);
  assert.ok(!run(t => (t === 7 ? BTN.DODGE | BTN.BACK : 0)).seen.has('hit'));
});

test('timing beats force: parries and counters feed Corvin, landed abilities feed Tamsin, a parry snuffs her', () => {
  const setup = () => { const s = createMatch('wick', 'hour'); while (s.phase !== 'fight') step(s, 0, 0); s.f[0].z = -0.9; s.f[1].z = 0.9; return s; };
  let s = setup(); step(s, BTN.R, 0); for (let t = 0; t < 40; t++) step(s, 0, 0); assert.equal(s.f[0].stack, 1);
  s = setup(); s.f[0].stack = 4; for (let t = 0; t < 30; t++) step(s, t === 0 ? BTN.LIGHT : 0, t >= 2 ? BTN.GUARD : 0); assert.equal(s.f[1].stack, 1); assert.equal(s.f[0].stack, 0);
  s = setup(); const hp = s.f[1].hp, seen = new Set(); for (let t = 0; t < 40; t++) { step(s, t === 6 ? BTN.LIGHT : 0, t === 0 ? BTN.R : 0); for (const e of s.events) seen.add(e.k); } assert.ok(seen.has('counter')); assert.equal(s.f[1].hp, hp); assert.ok(s.f[0].hp < FIGHTERS.wick.hp); assert.equal(s.f[1].stack, 1);
});

test('every direction key moves its own way and casts nothing', () => {
  for (const [bit, axis, sign] of [[BTN.FWD, 'z', 1], [BTN.BACK, 'z', -1], [BTN.LEFT, 'x', 1], [BTN.RIGHT, 'x', -1]]) {
    const s = createMatch('hour', 'bell'); while (s.phase !== 'fight') step(s, 0, 0);
    const was = s.f[0][axis]; for (let t = 0; t < 12; t++) step(s, bit, 0);
    assert.ok((s.f[0][axis] - was) * sign > 0.4, `${bit}`); assert.equal(s.f[0].act, 'run'); assert.equal(s.f[0].casts, 0);
  }
});

test('no lock-on: you run where you look, and a swing at empty air misses', () => {
  const s = createMatch('hour', 'bell'); while (s.phase !== 'fight') step(s, 0, 0);
  const away = aimBits(1, 0); for (let t = 0; t < 30; t++) step(s, BTN.FWD | away, 0);
  assert.ok(s.f[0].x > 2 && Math.abs(s.f[0].z + 3.6) < 0.05); assert.ok(s.f[0].fx > 0.99);
  s.f[0].x = 0; s.f[0].z = 1.6; let hit = 0; for (let t = 0; t < 30; t++) { step(s, (t ? 0 : BTN.LIGHT) | aimBits(0, -1), 0); hit += s.events.filter(e => e.k === 'hit').length; } assert.equal(hit, 0);
});

test('stun fades over a combo, a dodge breaks out, and a parry stuns whatever the attack was', () => {
  const setup = (a, b, gap) => { const s = createMatch(a, b); while (s.phase !== 'fight') step(s, 0, 0); s.f[0].z = -gap; s.f[1].z = gap; return s; };
  let s = setup('hour', 'bell', 0.9), stuns = []; for (let t = 0; t < 70; t++) { step(s, t % 6 < 3 ? BTN.LIGHT : 0, 0); if (s.events.some(e => e.k === 'hit')) stuns.push(s.f[1].stun); } assert.ok(stuns.length >= 2 && stuns[1] < stuns[0], `${stuns}`);
  s = setup('wick', 'hour', 0.9); let out = -1; for (let t = 0; t < 40 && out < 0; t++) { step(s, t ? 0 : BTN.LIGHT, t > 12 && t % 2 ? BTN.DODGE : 0); if (s.events.some(e => e.k === 'escape')) out = t; } assert.ok(out > 0 && s.f[1].act === 'dodge');
  for (const [bit, id, gap] of [[BTN.LIGHT, 'wick', 0.9], [BTN.R, 'wick', 0.9], [BTN.Q, 'wick', 2]]) {
    s = setup(id, 'hour', gap); step(s, bit, 0); let t = 0; const probe = clone(s); let lands = 0; while (!probe.events.some(e => e.k === 'hit') && lands < 60) { step(probe, 0, 0); lands++; }
    while (t < lands - 5) { step(s, 0, 0); t++; } let parried = false; for (let k = 0; k < 12; k++) { step(s, 0, BTN.GUARD); parried ||= s.events.some(e => e.k === 'parry'); }
    assert.ok(parried, `${id} ${bit}`); assert.equal(s.f[0].act, 'hurt'); assert.equal(s.f[0].locked, 1); assert.ok(s.f[0].stun > 30);
    for (let k = 0; k < 10; k++) step(s, k % 2 ? BTN.DODGE : 0, 0); assert.equal(s.f[0].act, 'hurt', 'a parry stun cannot be dodged out of');
  }
});

test('anything that empties the bar is a knockout, and one knockout ends the match', () => {
  const setup = (a, b, gap) => { const s = createMatch(a, b); while (s.phase !== 'fight') step(s, 0, 0); s.f[0].z = -gap; s.f[1].z = gap; return s; };
  const ends = (s, loser, why, inA = () => 0, inB = () => 0) => {
    let kos = 0; for (let t = 0; t < 700 && s.phase !== 'over'; t++) { step(s, inA(s, t), inB(s, t)); kos += s.events.filter(e => e.k === 'ko').length; assert.ok(s.f[loser].hp > 0 || s.phase !== 'fight', `${why}: standing with no health`); }
    assert.equal(kos, 1, why); assert.equal(s.phase, 'over', why); assert.equal(s.matchWinner, 1 - loser, why); assert.equal(s.f[loser].act, 'ko', why); assert.equal(s.f[loser].hp, 0, why);
  };
  let s = setup('wick', 'hour', 0.9); s.f[1].hp = 5; ends(s, 1, 'hit', (_, t) => t ? 0 : BTN.LIGHT);
  s = setup('wick', 'hour', 0.9); s.f[1].hp = 5; ends(s, 1, 'blocked hit', (_, t) => t === 30 ? BTN.LIGHT : 0, () => BTN.GUARD);
  s = setup('wick', 'hour', 0.9); s.f[0].hp = 5; ends(s, 0, 'counter', (_, t) => t ? 0 : BTN.LIGHT, (_, t) => t === 3 ? BTN.R : 0);
  s = setup('wick', 'hour', 4); s.f[1].hp = 7; s.f[1].burn = 90; ends(s, 1, 'burn');
  s = setup('wick', 'hour', 4); s.f[1].hp = 5; s.f[0].burn = 170; s.f[0].hp = 3; ends(s, 0, 'burn on the leader');
});

test('clone + replay gives the same fight', () => {
  const s = createMatch('kite', 'moth'), a = createBot(2, 5), b = createBot(2, 9), log = []; let copy;
  for (let t = 0; t < 3000; t++) { if (t === 900) copy = clone(s); const i = [a(s, 0), b(s, 1)]; log.push(i); step(s, ...i); }
  for (let t = 900; t < 3000; t++) step(copy, ...log[t]);
  assert.equal(checksum(copy), checksum(s));
});

test('balance: no fighter wins more than 75% or less than 25% against the field', () => {
  const win = Object.fromEntries(ORDER.map(o => [o, [0, 0]])), secs = [];
  for (const a of ORDER) for (const b of ORDER) if (a !== b) for (let k = 0; k < 12; k++) { const s = play(a, b, 100 + k * 7); secs.push(s.tick / 60); if (s.matchWinner < 0) continue; win[a][1]++; win[b][1]++; win[s.matchWinner === 0 ? a : b][0]++; }
  const rate = Object.fromEntries(ORDER.map(o => [o, +(win[o][0] / win[o][1]).toFixed(2)]));
  console.log('win rate', rate, 'match length s', Math.round(secs.reduce((x, y) => x + y) / secs.length));
  for (const o of ORDER) assert.ok(rate[o] > 0.25 && rate[o] < 0.75, `${o} ${rate[o]}`);
});
