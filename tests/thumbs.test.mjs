// node --test tests/thumbs.test.mjs : touch controls through the real rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, step, BTN } from '../src/sim/sim.js';
import { Thumbs } from '../src/game/thumbs.js';
import { FIGHTERS } from '../src/data/fighters.js';

const near = (a, b, e = 0.06) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < e;
function rig(id = 'tide', gap = 6) {
  const s = createMatch(id, 'bell'); s.phase = 'fight'; Object.assign(s.f[0], { x: 0, z: 0 }); Object.assign(s.f[1], { x: 0, z: gap }); const t = new Thumbs();
  return { s, t, go(n, how = {}) { for (let i = 0; i < n; i++) { const [a, b] = s.f; step(s, t.read({ stick: null, guard: false, attack: false, foe: Math.atan2(b.x - a.x, b.z - a.z), dist: Math.hypot(b.x - a.x, b.z - a.z), reach: 2.4, acting: a.act in FIGHTERS[id].moves, ...how }), 0); } return s.f[0]; } };
}
test('the stick runs in every direction', () => { for (let k = 0; k < 16; k++) { const yaw = k * Math.PI / 8 - 3, f = rig('tide', 9).go(20, { stick: yaw }); assert.ok(near(Math.atan2(f.x, f.z), yaw), `${yaw}`); } });
test('attack turns to the opponent, also while running away', () => { const g = rig('tide', 2); g.t.press(BTN.LIGHT); const f = g.go(3, { stick: Math.PI }); assert.equal(f.act, 'l1'); assert.ok(near(Math.atan2(f.fx, f.fz), 0)); });
test('holding attack walks up and lands the chain', () => { const g = rig('tide', 7); g.t.press(BTN.LIGHT); const hp = g.s.f[1].hp, seen = new Set(); for (let i = 0; i < 240; i++) seen.add(g.go(1, { attack: true }).act); assert.ok(seen.has('l3')); assert.ok(g.s.f[1].hp < hp); });
test('a dragged skill goes where it was dragged, even while running elsewhere', () => { const g = rig(); g.t.press(BTN.R, 1.9); const f = g.go(3, { stick: -1 }); assert.equal(f.act, 'r'); assert.ok(near(Math.atan2(f.fx, f.fz), 1.9)); assert.ok(near(Math.atan2(f.dx, f.dz), 1.9)); });
test('a tapped skill goes at the opponent', () => { const g = rig(); g.t.press(BTN.Q); const f = g.go(2); assert.equal(f.act, 'q'); assert.ok(near(Math.atan2(f.fx, f.fz), 0)); });
test('dodge goes the way the stick points', () => { const g = rig(); g.go(5, { stick: 2.2 }); g.t.press(BTN.DODGE); const f = g.go(2, { stick: 2.2 }); assert.equal(f.act, 'dodge'); assert.ok(near(Math.atan2(f.dx, f.dz), 2.2)); });
test('held attack never costs a dodge that would have worked without it', () => {
  const tryAt = (wait, attack) => { const g = rig('tide', 2); g.t.press(BTN.LIGHT); g.go(wait, { attack: true }); g.t.press(BTN.DODGE); for (let i = 0; i < 40; i++) if (g.go(1, { attack }).act === 'dodge') return true; return false; };
  let worked = 0; for (let w = 1; w < 60; w++) if (tryAt(w, false)) { worked++; assert.ok(tryAt(w, true), `after ${w}`); } assert.ok(worked > 20, `${worked}`);
});
test('guard holds and faces the opponent', () => { const f = rig().go(12, { guard: true, stick: Math.PI }); assert.equal(f.act, 'guard'); assert.ok(near(Math.atan2(f.fx, f.fz), 0)); });
