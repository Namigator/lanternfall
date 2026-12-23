// Every tunable number of the fighters. Times are 60 Hz ticks, distances meters, angles are cosines of the half-angle.
// A move is a list of timed events, played by sim/sim.js:
//   hit   {shape: arc|circle|line, range|radius|len+width, cos, dmg, stun, push, down, chip}
//   shoot {speed, radius, life, dmg, stun, push, burn, fx}      zone {at: foe|self|ahead, dist, radius, delay, every, count, dmg, ...}
//   counter {ticks, dmg, stun}: a hit taken in this window is refused and answered
//   move  {speed, ticks, dir: face|input, stop}                 leap {ticks, max}     buff {kind, ticks}     heal {hp}
import { MORE } from './fighters-more.js';

export const RULES = {
  arena: 12.5, bodyRadius: 0.42, roundsToWin: 1, version: 4, /* raise when rules, numbers or inputs change: only equal versions can play together */ roundTicks: 90 * 60, introTicks: 130, koTicks: 190,
  stamina: 100, staminaRegen: 0.55, dodgeCost: 26, dodgeTicks: 24, dodgeSpeed: 0.2, dodgeSafe: [2, 15],
  guardFront: 0.1, guardChip: 0.18, guardCost: 0.42, guardBreakStun: 62, parryTicks: 10, parryStun: 75, parryStunFar: 45, parryGap: 18,
  // Stun shrinks with every hit of a combo, and a dodge breaks out of it (not out of a parry, counter or guard-break stun).
  stunScale: 0.85, stunDrop: 0.15, stunFloor: 0.4, escapeAfter: 6, escapeCost: 40, escapeSafe: 18,
  // Attacks go where the player looks; a foe this close to that line (cosine) is aimed at exactly.
  assistLight: 0.5, assistRange: 4.5, assistCast: 0.9, turnRate: 0.28,
  meterDeal: 0.1, meterTake: 0.06, comboDrop: 0.08, comboFloor: 0.5, comboDown: 7, chillFull: 4, chillTicks: 240, freezeTicks: 62, soakDamage: 1.12, soakPush: 1.5, echoShare: 0.5, vampShare: 0.3, stackMax: 5, downTicks: 38, riseSafe: 32, bufferTicks: 12,
};
const arc = (range, cos, dmg, stun, push, more) => ({ do: 'hit', shape: 'arc', range, cos, dmg, stun, push, ...more });

export const FIGHTERS = {
  wick: {
    name: 'Tamsin Wick', title: 'The Lamplighter', element: 'fire', color: '#ff9a3c', hp: 1110, stack: { name: 'Flame', per: 0.08, on: 'ability' },
    trait: 'High Wick: each ability that lands raises her flame, +8% damage each, up to 5. Being parried snuffs it.', speed: 0.092,
    blurb: 'Keeps the harbour lamps lit and carries one into the ring. Controls the middle distance with fire.',
    moves: {
      l1: { total: 29, chain: 15, events: [{ at: 0, do: 'move', speed: 0.06, ticks: 9, stop: 1.7 }, { at: 9, ...arc(3.0, 0.2, 47, 22, 0.06) }] },
      l2: { total: 30, chain: 16, events: [{ at: 0, do: 'move', speed: 0.06, ticks: 9, stop: 1.7 }, { at: 9, ...arc(3.0, 0.2, 49, 22, 0.06) }] },
      l3: { total: 46, chain: 46, events: [{ at: 0, do: 'move', speed: 0.06, ticks: 14, stop: 1.7 }, { at: 17, ...arc(3.2, 0.1, 72, 34, 0.2, { heavy: 1 }) }] },
      q: { name: 'Flare Toss', text: 'Hurl a ball of lamp-oil fire. Burns for 3 s.', cd: 240, total: 40, events: [{ at: 14, do: 'shoot', speed: 0.25, radius: 0.55, life: 48, dmg: 98, stun: 30, push: 0.12, burn: 3, fx: 'wickFlare' }] },
      e: { name: 'Long Burn', text: 'Hold the lamp out and pour flame down a 6 m lane.', cd: 540, total: 82, turn: 0.035, events: [{ at: 8, do: 'fx', fx: 'wickBurn' }, ...[24, 32, 40, 48, 56, 64].map(at => ({ at, do: 'hit', shape: 'line', len: 6.2, width: 0.95, dmg: 29, stun: 13, push: 0.03 }))] },
      r: { name: 'Kindle Ring', text: 'Slam the pole down: a ring of fire throws the foe back.', cd: 660, total: 50, safe: [0, 12], events: [{ at: 16, do: 'fx', fx: 'wickRing', at0: 'self' }, { at: 16, do: 'fx', fx: 'wickRingB', at0: 'self' }, { at: 18, do: 'hit', shape: 'circle', radius: 3.4, dmg: 118, stun: 40, push: 0.34, heavy: 1 }] },
      f: { name: 'Thousand Lanterns', text: 'Every lantern over the lake falls on the foe: five fireballs.', ult: 1, total: 120, safe: [0, 100], events: [0, 1, 2, 3, 4].map(i => ({ at: 14 + i * 17, do: 'zone', at0: 'foe', radius: 2.1, delay: 30, every: 1, count: 1, dmg: 78, stun: 34, push: 0.05, heavy: 1, fx: 'wickMeteor' })) },
    },
  },
  hour: {
    name: 'Corvin Hale', title: 'The Storm Clock', element: 'storm', color: '#6db4ff', hp: 820, parry: 13, stack: { name: 'Tick', per: 0.06, on: 'timing' },
    trait: 'Escapement: a longer parry window. Each parry or last-moment dodge adds a Tick, +6% damage each, up to 5.', speed: 0.101,
    blurb: 'A clockmaker who winds lightning into a rapier made from a tower-clock hand. Fast, thin, precise.',
    moves: {
      l1: { total: 24, chain: 13, events: [{ at: 0, do: 'move', speed: 0.08, ticks: 7, stop: 1.7 }, { at: 7, ...arc(2.8, 0.7, 34, 18, 0.05) }] },
      l2: { total: 24, chain: 13, events: [{ at: 0, do: 'move', speed: 0.08, ticks: 7, stop: 1.7 }, { at: 7, ...arc(2.8, 0.7, 34, 18, 0.05) }] },
      l3: { total: 38, chain: 38, events: [{ at: 4, do: 'move', speed: 0.17, ticks: 9, stop: 1.6 }, { at: 13, ...arc(3.1, 0.6, 62, 32, 0.19, { heavy: 1 }) }] },
      q: { name: 'Second Hand', text: 'Dash 6 m in a blink and pierce whatever is on the line.', cd: 300, total: 34, safe: [6, 16], events: [{ at: 8, do: 'fx', fx: 'hourDash' }, { at: 8, do: 'move', speed: 0.75, ticks: 8 }, { at: 9, do: 'hit', shape: 'line', len: 6.2, width: 0.9, dmg: 92, stun: 30, push: 0.02 }] },
      e: { name: 'Grounding Rod', text: 'Mark the foe\'s spot. Lightning lands there and stuns.', cd: 480, total: 34, events: [{ at: 10, do: 'zone', at0: 'foe', radius: 1.7, delay: 36, every: 1, count: 1, dmg: 128, stun: 52, push: 0.02, heavy: 1, fx: 'hourRod' }] },
      r: { name: 'Dead Beat', text: 'Stop the pendulum for half a second. If a blow lands in that time, refuse it and answer for 95 and a stun.', cd: 600, total: 48, events: [{ at: 2, do: 'fx', fx: 'hourWind', at0: 'follow' }, { at: 3, do: 'counter', ticks: 32, dmg: 95, stun: 48, fx: 'hourDash' }] },
      f: { name: 'Midnight Stroke', text: 'Twelve strokes of the clock in one 14 m lance of lightning.', ult: 1, total: 104, safe: [0, 80], turn: 0.05, turnUntil: 34, events: [{ at: 0, do: 'fx', fx: 'hourLance' }, ...[0, 6, 12, 18].map((d, i) => ({ at: 47 + d, do: 'hit', shape: 'line', len: 14, width: 1.25, dmg: i === 3 ? 150 : 72, stun: 36, push: i === 3 ? 0.3 : 0.01, heavy: i === 3 ? 1 : 0, down: i === 3 ? 1 : 0 }))] },
    },
  },
  kite: {
    name: 'Isolde Fenn', title: 'The Kitemaker', element: 'wind', color: '#3fe0b4',
    trait: 'Light Frame: the quickest feet in the ring, and the shortest wait between throws.', hp: 980, speed: 0.104,
    blurb: 'Two sail-knives and a gale. Never stands where you last saw her.',
    moves: {
      l1: { total: 23, chain: 12, events: [{ at: 0, do: 'move', speed: 0.08, ticks: 7, stop: 1.4 }, { at: 7, ...arc(2.5, 0.25, 33, 19, 0.05) }] },
      l2: { total: 23, chain: 12, events: [{ at: 0, do: 'move', speed: 0.08, ticks: 7, stop: 1.4 }, { at: 7, ...arc(2.5, 0.25, 33, 19, 0.05) }] },
      l3: { total: 38, chain: 38, events: [{ at: 0, do: 'move', speed: 0.1, ticks: 14, stop: 1.4 }, { at: 11, ...arc(2.5, 0, 25, 20, 0.02) }, { at: 18, ...arc(2.6, 0, 33, 32, 0.2, { heavy: 1 }) }] },
      q: { name: 'Cut Line', text: 'Throw a crescent of cutting wind. Fast and cheap.', cd: 255, total: 32, events: [{ at: 9, do: 'shoot', speed: 0.3667, radius: 0.8, life: 30, dmg: 80, stun: 24, push: 0.12, fx: 'kiteCut' }] },
      e: { name: 'Updraft', text: 'Spin inside a whirlwind that drags the foe in. Five cuts.', cd: 510, total: 66, drift: 0.05, events: [{ at: 6, do: 'fx', fx: 'kiteWhirl', at0: 'follow' }, ...[14, 23, 32, 41].map(at => ({ at, do: 'hit', shape: 'circle', radius: 2.6, dmg: 28, stun: 18, push: -0.04 })), { at: 52, do: 'hit', shape: 'circle', radius: 2.8, dmg: 52, stun: 34, push: 0.28, heavy: 1 }] },
      r: { name: 'Tailwind', text: 'Ride a gust 6 m in any direction, untouchable. The next hit deals +40.', cd: 390, total: 22, safe: [0, 18], events: [{ at: 2, do: 'move', speed: 0.42, ticks: 14, dir: 'input' }, { at: 2, do: 'fx', fx: 'kiteStep', at0: 'input' }, { at: 2, do: 'buff', kind: 'edge', ticks: 180 }] },
      f: { name: 'String of Storms', text: 'Cut every string at once: six crescents, one after another.', ult: 1, total: 112, safe: [0, 90], turn: 0.05, events: [0, 1, 2, 3, 4, 5].map(i => ({ at: 12 + i * 13, do: 'shoot', speed: 0.3667, radius: 1.05, life: 30, dmg: 72, stun: 32, push: i === 5 ? 0.3 : 0.03, heavy: i === 5 ? 1 : 0, fx: 'kiteCut', roll: i })) },
    },
  },
  bell: {
    name: 'Bram Oster', title: 'The Bellfounder', element: 'bronze', color: '#ffc25a',
    trait: 'Cast Weight: his third swing and his leap cannot be interrupted.', hp: 1150, speed: 0.076,
    blurb: 'Casts bells for a living and swings the biggest one he made. Slow, and very hard to stop.',
    moves: {
      l1: { total: 44, chain: 27, events: [{ at: 4, do: 'move', speed: 0.05, ticks: 12, stop: 1.8 }, { at: 16, ...arc(3.0, 0.3, 58, 25, 0.12) }] },
      l2: { total: 46, chain: 29, events: [{ at: 4, do: 'move', speed: 0.05, ticks: 12, stop: 1.8 }, { at: 17, ...arc(3.0, 0.3, 60, 25, 0.12) }] },
      l3: { total: 58, chain: 58, armor: [6, 26], events: [{ at: 6, do: 'move', speed: 0.06, ticks: 14, stop: 1.8 }, { at: 24, ...arc(3.2, 0.4, 88, 44, 0.12, { heavy: 1, down: 1 }) }] },
      q: { name: 'Toll', text: 'Strike the floor: three eruptions of stone march forward.', cd: 390, total: 52, events: [2.4, 5, 7.8].map((dist, i) => ({ at: 18 + i * 9, do: 'zone', at0: 'ahead', dist, radius: 1.35, delay: 5, every: 1, count: 1, dmg: 76, stun: 30, push: 0.12, heavy: 1, fx: 'bellToll' })) },
      e: { name: 'Bronze Skin', text: '4 s: take 45% less damage and never flinch.', cd: 840, total: 28, events: [{ at: 6, do: 'fx', fx: 'bellSkin', at0: 'follow' }, { at: 10, do: 'buff', kind: 'skin', ticks: 240 }] },
      r: { name: 'Cast Down', text: 'Leap up to 7 m onto the foe and knock them flat.', cd: 660, total: 64, armor: [4, 32], events: [{ at: 8, do: 'leap', ticks: 24, max: 7 }, { at: 32, do: 'fx', fx: 'bellSlam', at0: 'self' }, { at: 32, do: 'hit', shape: 'circle', radius: 2.4, dmg: 108, stun: 40, push: 0.1, heavy: 1, down: 1 }] },
      f: { name: 'The Great Bell', text: 'One note, loud enough to break the ring. Huge radius.', ult: 1, total: 116, safe: [0, 84], events: [{ at: 40, do: 'fx', fx: 'bellSlam', at0: 'self' }, { at: 40, do: 'fx', fx: 'bellRing', at0: 'self' }, { at: 42, do: 'hit', shape: 'circle', radius: 4, dmg: 150, stun: 40, push: 0.02, heavy: 1 }, { at: 58, do: 'zone', at0: 'foe', radius: 2.4, delay: 4, every: 1, count: 1, dmg: 190, stun: 40, push: 0.1, heavy: 1, down: 1, fx: 'bellSlam' }] },
    },
  },
  moth: {
    name: 'Nerys Vole', title: 'The Mothkeeper', element: 'dusk', color: '#b678ff',
    trait: 'Lamp Eater: scythe cuts give back 20% of their damage as health.', hp: 1010, speed: 0.093,
    blurb: 'Tends the moths that eat lamplight. Pulls you close and drinks what you lose.',
    moves: {
      l1: { total: 31, chain: 17, events: [{ at: 0, do: 'move', speed: 0.06, ticks: 9, stop: 1.8 }, { at: 10, ...arc(3.1, 0, 48, 24, 0.02, { leech: 0.2 }) }] },
      l2: { total: 31, chain: 17, events: [{ at: 0, do: 'move', speed: 0.06, ticks: 9, stop: 1.8 }, { at: 10, ...arc(3.1, 0, 48, 24, 0.02, { leech: 0.2 }) }] },
      l3: { total: 50, chain: 50, events: [{ at: 0, do: 'move', speed: 0.06, ticks: 14, stop: 1.8 }, { at: 19, ...arc(3.4, -0.2, 80, 36, 0.16, { heavy: 1, leech: 0.2 }) }] },
      q: { name: 'Dusk Hook', text: 'A tendril of dusk reaches 8 m and drags the foe to you.', cd: 420, total: 46, events: [{ at: 4, do: 'fx', fx: 'mothHook' }, { at: 14, do: 'fx', fx: 'mothTether' }, { at: 20, do: 'hit', shape: 'line', len: 8.2, width: 0.95, dmg: 88, stun: 40, pull: 1.9, leech: 0.2 }] },
      e: { name: 'Moth Veil', text: 'Scatter into moths: untouchable for 1 s, reappear behind the foe. The next hit deals +40.', cd: 660, total: 70, safe: [2, 64], hide: [6, 58], events: [{ at: 4, do: 'fx', fx: 'mothVeil', at0: 'self' }, { at: 54, do: 'behind', dist: 1.9 }, { at: 54, do: 'buff', kind: 'edge', ticks: 180 }, { at: 54, do: 'fx', fx: 'mothVeil', at0: 'self' }] },
      r: { name: 'Dust Bloom', text: 'Leave a poison cloud on the foe\'s spot for 3.5 s.', cd: 660, total: 36, events: [{ at: 12, do: 'zone', at0: 'foe', radius: 2.4, delay: 24, every: 24, count: 8, dmg: 27, stun: 0, push: 0, slow: 1, fx: 'mothBloom' }] },
      f: { name: 'Eclipse Garden', text: 'The light goes in and does not come out. Pulls, crushes, heals you.', ult: 1, total: 110, safe: [0, 90], events: [{ at: 14, do: 'zone', at0: 'foe', radius: 3.6, delay: 10, every: 12, count: 8, dmg: 30, stun: 18, pull: 0.09, fx: 'mothEclipse' }, { at: 108, do: 'zone', at0: 'last', radius: 3.6, delay: 1, every: 1, count: 1, dmg: 170, stun: 44, push: 0.24, heavy: 1, leech: 0.6, fx: 'mothRing' }] },
    },
  },
};
Object.assign(FIGHTERS, MORE);
export const ORDER = Object.keys(FIGHTERS);

/** Damage of a move if everything lands, for the character cards. */
export function moveDamage(m) {
  let d = 0;
  for (const e of m.events) if (e.fire) d += e.fire.dmg * e.count; else if (e.dmg) d += e.dmg * (e.count ?? 1) + (e.burn ? e.burn * 16 : 0);
  return d;
}
