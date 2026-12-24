// node --test tests/rollback.test.mjs : two peers over a bad fake network must compute the same fight.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, checksum } from '../src/sim/sim.js';
import { createBot } from '../src/sim/bot.js';
import { Recorder, check } from '../src/game/replay.js';
import { Rollback } from '../src/net/rollback.js';

const BAD = { lag: 5, jitter: 3, loss: 0.05 };
for (const { a = 'hour', b = 'kite', ...net } of [{ lag: 1, jitter: 0, loss: 0 }, BAD, { lag: 8, jitter: 4, loss: 0.15 }, ...[['mage', 'tin'], ['rime', 'ward'], ['bow', 'shade'], ['plumb', 'dawn'], ['tide', 'debt']].map(([a, b]) => ({ a, b, ...BAD }))]) {
  test(`${a} and ${b}, lag ${net.lag} ticks, jitter ${net.jitter}, loss ${net.loss}`, () => {
    let now = 0, r = 12345; const rnd = () => { r = Math.imul(r, 48271) % 2147483647; return (r & 0xffff) / 65536; };
    const wires = [[], []], desync = [], shown = [0, 0], cancelled = [0, 0], dupes = [0, 0];
    const tapes = [0, 1].map(side => new Recorder({ a, b, names: ['A', 'B'], side, online: true })); const peers = [0, 1].map(side => { const seen = new Map(); return new Rollback({
      state: createMatch(a, b), side, onFinal: (_t, x, y) => tapes[side].add(x, y), onDesync: t => desync.push(t), onCancel: () => cancelled[side]++,
      onEvents: ev => { for (const e of ev) { shown[side]++; if (e.k === 'shoot' || e.k === 'zone') { const k = e.k + e.id; if (seen.has(k) && now - seen.get(k) < 4) dupes[side]++; seen.set(k, now); } } },
      send: m => { if (rnd() > net.loss) wires[1 - side].push([now + net.lag + rnd() * net.jitter, JSON.stringify(m)]); } }); });
    const bots = [createBot(2, 3), createBot(2, 8)], sums = [new Map(), new Map()];
    for (now = 0; now < 5000; now++) for (const side of [0, 1]) {
      const p = peers[side];
      wires[side] = wires[side].filter(([at, m]) => { if (at > now) return true; p.receive(JSON.parse(m)); return false; });
      if (side === 1 && now % 40 === 0) continue; // one clock runs slower
      p.advance(bots[side](p.state, side));
      for (const [t, v] of p.sums) if (t <= p.remoteTick && p.dirty > t) sums[side].set(t, v);
    }
    let same = 0; for (const [t, v] of sums[0]) if (sums[1].has(t)) { assert.equal(v, sums[1].get(t), `tick ${t}`); same++; }
    console.log({ ...net, ticks: peers.map(p => p.tick), rollbacks: peers.map(p => p.rollbacks), same, shown, cancelled, dupes });
    assert.equal(desync.length, 0); assert.ok(same > 3500); assert.ok(Math.min(...peers.map(p => p.tick)) > 4000);
    assert.deepEqual(dupes, [0, 0]);
    // Both players' recordings hold the same fight, and it ends like the one that was played.
    const recs = tapes.map(t => t.finish()); if (peers[0].state.phase === 'over') { assert.ok(recs[0] && recs[1]); assert.deepEqual(recs[0].in, recs[1].in); assert.ok(check(recs[0]).ok); assert.equal(recs[0].winner, peers[0].state.matchWinner); console.log('recorded', recs[0].ticks, 'ticks,', JSON.stringify(recs[0]).length, 'bytes'); }
  });
}
