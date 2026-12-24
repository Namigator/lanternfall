// How good a match is to watch, worked out from the fight itself. Pure. Interface: rate(record) -> {score 0-100, why: [short reasons, best first], hero: side to film, peak: tick of the best moment, title, text}.
import { createMatch, step } from '../sim/sim.js';
import { FIGHTERS } from '../data/fighters.js';
import { unpack } from './replay.js';

export const GOOD = 60; // Worth uploading from here up.
const clamp = v => Math.max(0, Math.min(1, v)), pct = v => Math.max(1, Math.round(v * 100));

export function rate(rec) {
  const [x, y] = rec.in.map(unpack), s = createMatch(rec.a, rec.b), full = [rec.a, rec.b].map(id => FIGHTERS[id].hp);
  const hp = [1, 1], worst = [0, 0], skill = [0, 0], combo = [0, 0], moves = [new Set(), new Set()], hits = [], big = []; let lead = -1, swaps = 0, last = 0, lull = 0, go = 0, ko = false, ults = 0, end = 0;
  const moment = (t, v) => big.push([t, v]);
  for (let t = 0; t < rec.ticks && s.phase !== 'over'; t++) {
    step(s, x[t] ?? 0, y[t] ?? 0);
    for (const e of s.events) {
      if (e.k === 'go') go = last = s.tick;
      else if (e.k === 'start') moves[e.who].add(e.act); else if (e.k === 'ult') { ults++; moves[e.who].add('f'); moment(s.tick + 40, 30); }
      else if (e.k === 'hit' || e.k === 'counter') { if (s.tick - last > 60) lull = Math.max(lull, s.tick - last); last = s.tick; hits.push(s.tick); if (e.dmg > 60) moment(s.tick, e.dmg / 5); }
      else if (e.k === 'parry' || e.k === 'perfect' || e.k === 'reflect') { skill[e.who] += e.k === 'perfect' ? 0.6 : 1; moment(s.tick, 14); } else if (e.k === 'grace') { skill[e.who] += 2; moment(s.tick, 40); }
      else if (e.k === 'ko') { ko = true; end = s.tick; moment(s.tick, 45); } else if (e.k === 'time') end = s.tick;
    }
    if (s.phase !== 'fight') continue;
    s.f.forEach((f, i) => { hp[i] = Math.max(0, f.hp) / full[i]; combo[1 - i] = Math.max(combo[1 - i], f.act === 'hurt' || f.act === 'down' ? f.comboDmg / full[i] : 0); });
    worst[0] = Math.max(worst[0], hp[1] - hp[0]); worst[1] = Math.max(worst[1], hp[0] - hp[1]);
    // A change of lead counts only once it is clear, so trading single hits is not drama.
    const d = hp[0] - hp[1]; if (Math.abs(d) > 0.06) { const now = d > 0 ? 0 : 1; if (lead >= 0 && now !== lead) { swaps++; moment(s.tick, 18); } lead = now; }
  }
  const w = s.matchWinner, hero = w >= 0 ? w : skill[1] > skill[0] ? 1 : 0, left = Math.max(0, s.f[hero].hp) / full[hero], secs = ((end || s.tick) - go) / 60, back = w >= 0 ? worst[w] : 0, tricks = skill[0] + skill[1], best = Math.max(...combo), rival = Math.min(moves[0].size, moves[1].size);
  const parts = [
    [22 * clamp(1 - left / 0.45), left < 0.25 && w >= 0 && `won with ${pct(left)}% health left`], [22 * clamp(back / 0.4), back > 0.2 && `came back from ${pct(back)}% behind`], [14 * clamp(swaps / 3), swaps > 1 && `the lead changed ${swaps} times`],
    [14 * clamp(tricks / 7), tricks >= 3 && `${Math.round(tricks)} parries and perfect dodges`], [8 * clamp(best / 0.35), best > 0.28 && `one combo took ${pct(best)}% of the health bar`], [6 * clamp(ults / 2), ults > 1 && `${ults} ultimates`], [6 * (ko ? 1 : 0), false],
    [8 * clamp(hits.length / Math.max(1, secs) / 0.8), false],
  ];
  // Long waits, a one-sided opponent and very short fights lose viewers whatever else happens.
  let score = parts.reduce((n, p) => n + p[0], 0) - 14 * clamp((lull - 360) / 600) - 14 * clamp((4 - rival) / 3) - 22 * clamp((14 - secs) / 10); if (!rec.online) score *= 0.8;
  const why = parts.filter(p => p[1]).sort((p, q) => q[0] - p[0]).map(p => p[1]).slice(0, 3), who = i => `${rec.names[i]} (${FIGHTERS[[rec.a, rec.b][i]].name})`, cap = t => t[0].toUpperCase() + t.slice(1);
  // The moment with the most going on in the second around it.
  const heat = t => big.reduce((n, [u, v]) => n + (Math.abs(u - t) < 45 ? v : 0), 0), peak = big.map(([t]) => t).sort((p, q) => heat(q) - heat(p))[0] ?? Math.round(rec.ticks / 2);
  const versus = `${who(hero)} vs ${who(1 - hero)}`, hook = why[0] ? cap(why[0]) : '', title = [hook && `${rec.names[hero]} ${why[0].startsWith('won') || why[0].startsWith('came') ? why[0] : `vs ${rec.names[1 - hero]}: ${why[0]}`}`, `${FIGHTERS[[rec.a, rec.b][hero]].name} vs ${FIGHTERS[[rec.a, rec.b][1 - hero]].name}`, 'Lanternfall'].filter(Boolean).join(' | ').slice(0, 100);
  return { score: Math.round(100 * clamp(score / 110)), why, hero, peak, title, text: `${versus}\nSeen from ${rec.names[hero]}'s side.${why.length ? `\n\n${why.map(r => `- ${cap(r)}`).join('\n')}` : ''}\n\nPlay it free in your browser: https://demo.xpo.dev/avi/lanternfall/` };
}
