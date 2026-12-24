// node --test tests/replay.test.mjs : a recorded match replays to exactly the same fight.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BotMatch } from '../src/game/match.js';
import { ReplayMatch, check, parse, cleanName } from '../src/game/replay.js';
import { checksum } from '../src/sim/sim.js';
import { ORDER } from '../src/data/fighters.js';

function fight(a, b, seed) { const live = [], m = new BotMatch({ a, b, name: 'Avi', level: 2, auto: true, seed, onEvents: ev => live.push(JSON.stringify(ev)) }); while (m.state.phase !== 'over') m.tick(0); const sum = checksum(m.state); for (let i = 0; i < 54; i++) m.tick(0); return { live, sum, rec: m.recorder.finish(), winner: m.state.matchWinner }; }
for (let i = 0; i < ORDER.length; i++) test(`${ORDER[i]}: the replay has the same events and the same end`, () => {
  const { live, sum, rec, winner } = fight(ORDER[i], ORDER[(i + 4) % ORDER.length], i + 2), copy = parse(JSON.stringify(rec)), again = [], r = new ReplayMatch(copy, 0, ev => again.push(JSON.stringify(ev)));
  while (r.state.phase !== 'over') r.tick(); assert.equal(checksum(r.state), sum); assert.equal(copy.winner, winner); assert.deepEqual(again, live.slice(0, again.length)); assert.ok(JSON.stringify(rec).length < 150000);
});
test('seeking lands on the same moment as playing up to it', () => { const { rec } = fight('tide', 'bow', 5), a = new ReplayMatch(rec), b = new ReplayMatch(rec); for (let i = 0; i < 700; i++) a.tick(); b.seek(1500); b.seek(700); assert.equal(checksum(a.state), checksum(b.state)); assert.equal(a.state.tick, b.state.tick); });
test('broken, foreign and old files are refused with a reason', () => {
  const { rec } = fight('wick', 'hour', 3), bad = x => JSON.stringify({ ...rec, ...x });
  assert.throws(() => parse('hello'), /not a Lanternfall/); assert.throws(() => parse('{}'), /not a Lanternfall/); assert.throws(() => parse(bad({ a: '__proto__' })), /not a Lanternfall/); assert.throws(() => parse(bad({ rules: 1 })), /older rules/);
  assert.throws(() => parse(bad({ in: ['0.zzzzzz', '0'] })), /damaged/); assert.throws(() => parse(bad({ sum: 5 })), /damaged/); assert.equal(check(rec).ok, true);
});
test('nicknames are trimmed, short and plain', () => { assert.equal(cleanName('  a\u202e\n b  '), 'a b'); assert.equal(cleanName('x'.repeat(40)).length, 16); assert.equal(cleanName(undefined), ''); assert.equal(cleanName('אבינדב'), 'אבינדב'); });
