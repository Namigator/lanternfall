// node --test tests/mechanics.test.mjs : each special rule of the ten later fighters, one at a time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, step as raw, BTN, aimBits } from '../src/sim/sim.js';
import { FIGHTERS, RULES } from '../src/data/fighters.js';

const look = (s, i, b) => (b >> 11 ? b : b | aimBits(s.f[1 - i].x - s.f[i].x, s.f[1 - i].z - s.f[i].z));
function setup(a, b, gap) { const s = createMatch(a, b); while (s.phase !== 'fight') raw(s, 0, 0); s.f[0].z = -gap / 2; s.f[1].z = gap / 2; return s; }
/** Runs `n` ticks; `a` and `b` give each side's buttons for a tick. Returns every event. */
function run(s, n, a = () => 0, b = () => 0) { const all = []; for (let t = 0; t < n; t++) { raw(s, look(s, 0, a(t)), look(s, 1, b(t))); all.push(...s.events); } return all; }
const once = bit => t => (t ? 0 : bit), gap = s => Math.hypot(s.f[0].x - s.f[1].x, s.f[0].z - s.f[1].z), hits = (ev, by = 0) => ev.filter(e => e.k === 'hit' && e.by === by);

test('gravity: the well pulls the foe to its middle', () => {
  const s = setup('plumb', 'bell', 5); run(s, 17, once(BTN.E)); const at = s.zones[0]; s.f[1].x = at.x + 3.5; run(s, 80); assert.ok(Math.hypot(s.f[1].x - at.x, s.f[1].z - at.z) < 1.2);
});
test('lift takes the foe off the floor and puts them back', () => { const s = setup('plumb', 'bell', 2); let top = 0; run(s, 100, t => { top = Math.max(top, s.f[1].y); return t ? 0 : BTN.R; }); assert.ok(top > 0.8, `${top}`); assert.equal(s.f[1].y, 0); });
test('bulwark soaks up damage and sends a shot back to its owner', () => {
  const s = setup('ward', 'bow', 6); run(s, 10, once(BTN.E)); const full = [s.f[0].hp, s.f[1].hp], ev = run(s, 60, () => 0, once(BTN.LIGHT));
  assert.ok(ev.some(e => e.k === 'reflect')); assert.equal(s.f[0].hp, full[0]); assert.ok(s.f[1].hp < full[1]);
  const m = setup('ward', 'bell', 2); run(m, 10, once(BTN.E)); const hp = m.f[0].hp; assert.ok(run(m, 40, () => 0, once(BTN.LIGHT)).some(e => e.k === 'absorb')); assert.equal(m.f[0].hp, hp);
});
test('the fourth chill freezes', () => { const s = setup('rime', 'bell', 4); s.f[1].chill = 3; s.f[1].chillT = 200; assert.ok(run(s, 40, once(BTN.Q)).some(e => e.k === 'freeze')); assert.ok(s.f[1].frozen > 0); run(s, 80); assert.equal(s.f[1].act, 'idle'); });
test('arrows hurt more from far away', () => { const near = hits(run(setup('bow', 'bell', 1.5), 60, once(BTN.LIGHT)))[0].dmg, far = hits(run(setup('bow', 'bell', 10), 60, once(BTN.LIGHT)))[0].dmg; assert.ok(far > near * 1.35, `${near} ${far}`); });
test('a snare holds whoever walks in, and is used up', () => { const s = setup('bow', 'bell', 3), ev = run(s, 160, once(BTN.R), () => BTN.FWD); assert.ok(ev.some(e => e.k === 'root')); assert.equal(s.zones.length, 0); assert.ok(hits(ev).length); });
test('the archmage\'s third ability is cast twice over', () => {
  const s = setup('mage', 'bell', 8), n = []; for (let k = 0; k < 4; k++) { s.f[0].cd = [0, 0, 0]; n.push(run(s, 50, once(BTN.Q)).filter(e => e.k === 'shoot').length); s.shots = []; } assert.deepEqual(n, [1, 1, 3, 1]);
});
test('a seeker steers, a blink moves six metres and leaves a rune', () => {
  const s = setup('mage', 'bell', 8); run(s, 14, once(BTN.Q)); s.f[1].x = 4; assert.ok(hits(run(s, 90)).length); const z = s.f[0].z; const ev = run(s, 40, t => (t ? 0 : BTN.E | BTN.BACK)); assert.ok(Math.abs(s.f[0].z - z) + Math.abs(s.f[0].x) > 3); assert.ok(ev.some(e => e.k === 'blink') && ev.some(e => e.k === 'zoneHit'));
});
test('soaked foes take more', () => { const hit = wet => { const s = setup('tide', 'bell', 2); s.f[1].soak = wet; return hits(run(s, 30, once(BTN.LIGHT)))[0].dmg; }; assert.ok(hit(200) > hit(0)); });
test('the red debt: costs health, never the last of it, and hits harder when hurt', () => {
  const s = setup('debt', 'bell', 9); s.f[0].hp = 10; run(s, 20, once(BTN.E)); assert.equal(s.f[0].hp, 1); assert.equal(s.phase, 'fight'); const dmg = hp => { const s = setup('debt', 'bell', 2); s.f[0].hp = hp; return hits(run(s, 30, once(BTN.LIGHT)))[0].dmg; }; assert.ok(dmg(100) > dmg(1140) * 1.3);
  const v = setup('debt', 'bell', 2); v.f[0].hp = 500; v.f[0].vamp = 100; run(v, 30, once(BTN.LIGHT)); assert.ok(v.f[0].hp > 500);
});
test('a sentry fires by itself, two at most; a mine waits', () => {
  const s = setup('tin', 'bell', 7); run(s, 40, once(BTN.Q)); const ev = run(s, 240); assert.ok(ev.filter(e => e.k === 'shoot').length >= 4 && hits(ev).length >= 2); for (let k = 0; k < 3; k++) { s.f[0].cd = [0, 0, 0]; run(s, 40, once(BTN.Q)); } assert.equal(s.zones.filter(z => z.prop === 'sentry').length, 2);
  const m = setup('tin', 'bell', 9); run(m, 100, once(BTN.E)); assert.equal(m.zones.length, 1); assert.ok(run(m, 200, () => 0, () => BTN.FWD).some(e => e.k === 'zoneHit' && e.prop === 'mine'));
});
test('glass knife lands him behind the foe; trading places swaps; blows from behind hurt more', () => {
  const s = setup('shade', 'bell', 6); run(s, 30, once(BTN.Q)); assert.ok(gap(s) < 3); assert.ok((s.f[0].x - s.f[1].x) * s.f[1].fx + (s.f[0].z - s.f[1].z) * s.f[1].fz < 0);
  const t = setup('shade', 'bell', 6); const [a, b] = t.f.map(f => f.z); run(t, 10, once(BTN.R)); assert.ok(Math.abs(t.f[0].z - b) < 0.6 && Math.abs(t.f[1].z - a) < 0.6);
  const back = turn => { const s = setup('shade', 'bell', 1.8); s.f[1].fz *= turn; return hits(run(s, 20, once(BTN.LIGHT)))[0]; }; assert.ok(back(-1).dmg > back(1).dmg * 1.25 && back(-1).back);
});
test('second dawn saves once, not twice', () => {
  const s = setup('wick', 'dawn', 1.8); s.f[1].hp = 5; assert.ok(run(s, 40, once(BTN.LIGHT)).some(e => e.k === 'grace')); assert.equal(s.phase, 'fight'); assert.ok(s.f[1].hp >= 60); run(s, 90); s.f[1].hp = 5; s.f[0].z = s.f[1].z - 1.8; s.f[0].x = s.f[1].x; run(s, 40, once(BTN.LIGHT)); assert.equal(s.phase, 'ko');
});
test('hallowed ground heals its owner', () => { const s = setup('dawn', 'bell', 9); s.f[0].hp = 300; run(s, 260, once(BTN.E)); assert.ok(s.f[0].hp >= 390); });
test('version number went up with the new rules', () => { assert.ok(RULES.version >= 4); assert.equal(Object.keys(FIGHTERS).length, 15); });
