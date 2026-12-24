// node --test tests/interest.test.mjs : the rating prefers close, lively fights and says why.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BotMatch } from '../src/game/match.js';
import { rate, GOOD } from '../src/game/interest.js';
import { FIGHTERS, ORDER } from '../src/data/fighters.js';

const fight = (i, idle) => { const m = new BotMatch({ a: ORDER[i % 15], b: ORDER[(i * 7 + 3) % 15], name: 'Avi', level: 2, auto: !idle, seed: i + 1, onEvents() {} }); while (m.state.phase !== 'over') m.tick(0); const r = m.recorder.finish(), w = m.state.matchWinner; return { r: { ...r, online: true, names: ['Avi', 'Kenji'] }, left: w < 0 ? 0 : m.state.f[w].hp / FIGHTERS[m.state.f[w].id].hp, w }; };
const all = Array.from({ length: 60 }, (_, i) => fight(i)).map(x => ({ ...x, q: rate(x.r) })), mean = l => l.reduce((n, x) => n + x.q.score, 0) / l.length;
test('close finishes beat one-sided ones, and some but not most fights are worth uploading', () => { const s = [...all].sort((x, y) => x.left - y.left); assert.ok(mean(s.slice(0, 20)) > mean(s.slice(-20)) + 12, `${mean(s.slice(0, 20))} ${mean(s.slice(-20))}`); const n = all.filter(x => x.q.score >= GOOD).length; assert.ok(n >= 6 && n <= 30, `${n}`); });
test('someone standing still is never worth uploading', () => { for (let i = 0; i < 8; i++) assert.ok(rate(fight(i, true).r).score < 30); });
test('it films the winner, and the best moment lies inside the fight', () => { for (const { r, q, w } of all) { if (w >= 0) assert.equal(q.hero, w); assert.ok(q.peak > 0 && q.peak <= r.ticks + 45); assert.ok(q.title.length <= 100 && !/[<>]/.test(q.title)); assert.ok(q.text.includes('Avi')); } });
test('the same match always gets the same rating', () => assert.deepEqual(rate(all[3].r), all[3].q));
