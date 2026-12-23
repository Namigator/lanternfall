// The ten fighters added in version 10, in the format explained at the top of fighters.js, plus these events and fields:
//   shoot  look: how the shot is drawn · angle: [cos, sin] turns it · home: how hard it steers · grow / growMax: extra damage per tick flown · blink: a hit puts the thrower behind the foe
//   zone   drag + reach: pulls the foe in · trap: waits for a foe this close, for `life` ticks · fire: shoots `count` times · heal · max: how many can stand at once · prop: a drawn object
//   any    chill (the fourth freezes) · root · lift · soak · slow (ticks)
//   ride / block / hide: ticks of a move drawn on a wave, in ice, unseen
//   blink {dist}   swap {len}   flit {off: place around the foe}   pay {hp}   shield {hp, ticks}   heal {hp}   move dir: foe | back
// Fighter fields: lightRange (aim help for ranged basic attacks), rage, backstab, grace, machines, bot (ability ranges and preferred distance for the computer).
const arc = (range, cos, dmg, stun, push, more) => ({ do: 'hit', shape: 'arc', range, cos, dmg, stun, push, ...more });
const line = (len, width, dmg, stun, push, more) => ({ do: 'hit', shape: 'line', len, width, dmg, stun, push, ...more });
const ring = (radius, dmg, stun, push, more) => ({ do: 'hit', shape: 'circle', radius, dmg, stun, push, ...more });
const zone = (at0, radius, delay, dmg, stun, more) => ({ do: 'zone', at0, radius, delay, every: 1, count: 1, dmg, stun, ...more });
const shot = (look, speed, radius, life, dmg, stun, push, more) => ({ do: 'shoot', look, speed, radius, life, dmg, stun, push, ...more });
const step = (speed, ticks, stop = 1.7, at = 0) => ({ at, do: 'move', speed, ticks, stop });
const fx = (at, id, at0) => ({ at, do: 'fx', fx: id, at0 });
/** [cos, sin] of small angles, written out so every browser has the same digits. */
const TURN = { a0: [1, 0], r1: [0.98, 0.199], l1: [0.98, -0.199], r2: [0.921, 0.389], l2: [0.921, -0.389], r3: [0.825, 0.565], l3: [0.825, -0.565] };

export const MORE = {
  plumb: {
    name: 'Orla Penn', title: 'The Plumbline', element: 'gravity', color: '#7d8bff', hp: 1140, speed: 0.095,
    trait: 'Dead Weight: her abilities leave the foe heavy, 40% slower for 1.5 s.',
    blurb: 'Hangs weights for the harbour masons and knows exactly how much everything wants to fall.',
    bot: { q: 9, e: 9, r: 2.9, f: 9 },
    moves: {
      l1: { total: 30, chain: 16, events: [step(0.06, 9), { at: 9, ...arc(3.1, 0.1, 51, 24, 0.04) }] },
      l2: { total: 30, chain: 16, events: [step(0.06, 9), { at: 9, ...arc(3.1, 0.1, 51, 24, 0.04) }] },
      l3: { total: 48, chain: 48, events: [step(0.06, 14), { at: 18, ...arc(3.2, 0.1, 74, 36, -0.05, { heavy: 1 }) }] },
      q: { name: 'Slow Star', text: 'Send out a heavy star. It drags the foe towards it as it passes.', cd: 300, total: 42, events: [{ at: 15, ...shot('star', 0.18, 0.7, 66, 108, 34, 0.04, { drag: 0.045, reach: 3.4, slow: 90 }) }] },
      e: { name: 'The Well', text: 'Open a well under the foe: for 3 s it pulls them in, then it slams shut.', cd: 720, total: 38, events: [{ at: 14, ...zone('foe', 2.1, 26, 20, 0, { every: 30, count: 5, slow: 60, drag: 0.034, reach: 4.6, fx: 'gravWell' }) }, { at: 14, ...zone('last', 2.1, 178, 74, 34, { push: 0.05, slow: 90, heavy: 1, fx: 'gravShut' }) }] },
      r: { name: 'Weightless', text: 'Everything around her floats for a second, the foe included.', cd: 660, total: 46, safe: [0, 12], events: [fx(12, 'gravLift', 'self'), { at: 17, ...ring(3.4, 80, 66, 0, { lift: 56, slow: 90 }) }] },
      f: { name: 'Fallen Moon', text: 'Pull a small moon out of the sky. The ground drags the foe under it.', ult: 1, total: 112, safe: [0, 96], events: [{ at: 16, ...zone('foe', 4, 84, 330, 46, { push: 0.1, drag: 0.05, reach: 8, slow: 120, heavy: 1, down: 1, prop: 'moon', fx: 'gravMoon' }) }] },
    },
  },
  ward: {
    name: 'Joss Arden', title: 'The Unbent', element: 'force', color: '#ff7ab8', hp: 960, speed: 0.095, stack: { name: 'Pressure', per: 0.07, on: 'guarded' },
    trait: 'Pressure: every blow he blocks or parries comes back as +7% damage, up to 5. A broken guard empties it.',
    blurb: 'Fights with open hands. Stands in front of things that ought to knock him over, and doesn\'t.',
    bot: { q: 4.4, e: 6, r: 6, f: 4.8 },
    moves: {
      l1: { total: 22, chain: 12, events: [step(0.09, 7, 1.3), { at: 7, ...arc(2.2, 0.4, 35, 18, 0.05) }] },
      l2: { total: 22, chain: 12, events: [step(0.09, 7, 1.3), { at: 7, ...arc(2.2, 0.4, 35, 18, 0.05) }] },
      l3: { total: 40, chain: 40, events: [step(0.1, 13, 1.3), { at: 14, ...arc(2.5, 0.2, 68, 32, 0.24, { heavy: 1 }) }] },
      q: { name: 'Force Palm', text: 'Push the air itself: a blow that lands 4.6 m away and throws the foe back.', cd: 300, total: 36, events: [fx(6, 'forcePalm'), { at: 11, ...line(4.6, 1.0, 88, 30, 0.4) }] },
      e: { name: 'Bulwark', text: 'An aura for 3.5 s. It soaks up 170 damage and sends shots back to whoever fired them.', cd: 780, total: 24, events: [fx(4, 'forceBloom', 'self'), { at: 6, do: 'shield', hp: 170, ticks: 210 }] },
      r: { name: 'Closing Step', text: 'Walk through whatever is coming, 6 m, and lift the foe off their feet.', cd: 480, total: 42, armor: [2, 22], events: [{ at: 3, do: 'move', speed: 0.42, ticks: 14, stop: 1.4 }, { at: 18, ...ring(2.1, 90, 44, 0.02, { lift: 34, heavy: 1 }) }] },
      f: { name: 'Unbound', text: 'Eight palms in two seconds, then one with everything behind it.', ult: 1, total: 118, safe: [0, 98], turn: 0.05, events: [...[0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ at: 16 + i * 8, ...line(5.2, 1.3, 27, 20, 0.004) })), ...[16, 40, 64].map(at => fx(at - 5, 'forcePalm')), fx(82, 'forcePalm'), fx(84, 'forceBloom', 'self'), { at: 88, ...line(6, 1.6, 150, 40, 0.4, { heavy: 1, down: 1 }) }] },
    },
  },
  rime: {
    name: 'Eira Holt', title: 'The Icewright', element: 'frost', color: '#a9ecff', hp: 1010, speed: 0.09,
    trait: 'Deep Cold: ability hits chill the foe and slow them. The fourth chill freezes them solid for a second.',
    blurb: 'Cuts lake ice into bridges all winter. In the ring she skips the bridges.',
    bot: { q: 7, e: 8, r: 2.9, f: 9 },
    moves: {
      l1: { total: 30, chain: 16, events: [step(0.06, 9), { at: 9, ...arc(3.0, 0.3, 45, 22, 0.06) }] },
      l2: { total: 30, chain: 16, events: [step(0.06, 9), { at: 9, ...arc(3.0, 0.3, 45, 22, 0.06) }] },
      l3: { total: 46, chain: 46, events: [step(0.06, 14), { at: 17, ...arc(3.1, 0.2, 70, 34, 0.16, { heavy: 1, chill: 1 }) }] },
      q: { name: 'Icicle Fan', text: 'Three icicles in a fan. Each one that hits chills.', cd: 270, total: 36, events: ['a0', 'l1', 'r1'].map(k => ({ at: 12, ...shot('icicle', 0.32, 0.42, 32, 42, 22, 0.05, { chill: 1, angle: TURN[k] }) })) },
      e: { name: 'Black Ice', text: 'Freeze the ground under the foe for 4 s. Standing on it chills, again and again.', cd: 660, total: 36, events: [{ at: 12, ...zone('foe', 2.7, 24, 17, 0, { every: 36, count: 7, slow: 40, chill: 1, prop: 'ice', fx: 'frostField' }) }] },
      r: { name: 'Ice Block', text: 'Seal herself in ice: untouchable for a second and 60 health back. Then it bursts.', cd: 780, total: 82, safe: [4, 68], block: [6, 64], events: [{ at: 8, do: 'heal', hp: 60 }, fx(56, 'frostBurst', 'self'), { at: 64, ...ring(3.1, 84, 34, 0.2, { chill: 2, heavy: 1 }) }] },
      f: { name: 'Long Winter', text: 'Five eruptions of ice, each where the foe is standing. The fourth to land freezes them.', ult: 1, total: 118, safe: [0, 100], events: [0, 1, 2, 3, 4].map(i => ({ at: 14 + i * 17, ...zone('foe', 2.1, 28, 72, 30, { push: 0.03, chill: 1, heavy: 1, fx: 'frostSpike' }) })) },
    },
  },
  bow: {
    name: 'Wren Talloway', title: 'The Longshot', element: 'bow', color: '#e6f06a', hp: 780, speed: 0.095, lightRange: 14,
    trait: 'Long Flight: arrows hit harder the farther they fly, up to +60%. Up close they barely sting.',
    blurb: 'Lights the lanterns across the lake from the near shore, one arrow each.',
    bot: { q: 13, e: 6, r: 4, f: 13, far: 7 },
    moves: {
      l1: { total: 32, chain: 22, events: [{ at: 11, ...shot('arrow', 0.5, 0.32, 24, 29, 16, 0.05, { grow: 0.04, growMax: 0.6 }) }] },
      l2: { total: 32, chain: 22, events: [{ at: 11, ...shot('arrow', 0.5, 0.32, 24, 29, 16, 0.05, { grow: 0.04, growMax: 0.6 }) }] },
      l3: { total: 48, chain: 48, events: [{ at: 18, ...shot('arrow', 0.6, 0.36, 20, 50, 30, 0.2, { grow: 0.05, growMax: 0.6, heavy: 1 }) }] },
      q: { name: 'Skewer', text: 'Draw all the way back and loose one arrow that crosses the ring in a third of a second.', cd: 330, total: 56, turn: 0.12, turnUntil: 28, events: [fx(6, 'bowDraw', 'follow'), { at: 30, ...shot('bolt', 0.85, 0.42, 18, 88, 36, 0.36, { grow: 0.06, growMax: 0.6, heavy: 1 }) }] },
      e: { name: 'Spread', text: 'Five arrows at once in a wide fan.', cd: 360, total: 40, events: ['a0', 'l1', 'r1', 'l2', 'r2'].map(k => ({ at: 14, ...shot('arrow', 0.42, 0.34, 24, 27, 22, 0.12, { angle: TURN[k], grow: 0.03, growMax: 0.6 }) })) },
      r: { name: 'Snare Step', text: 'Spring back 5 m and leave a snare. Whoever steps in it is held for a second.', cd: 480, total: 26, safe: [0, 14], events: [{ at: 1, ...zone('self', 1.3, 14, 46, 10, { trap: 0.9, life: 480, max: 1, root: 66, prop: 'snare' }) }, { at: 1, do: 'move', speed: 0.42, ticks: 14, dir: 'back' }] },
      f: { name: 'Every Arrow She Owns', text: 'They go up. Two seconds of them come down.', ult: 1, total: 74, safe: [0, 60], events: [fx(8, 'bowDraw', 'follow'), { at: 24, ...zone('foe', 3.3, 34, 32, 11, { every: 8, count: 14, slow: 30, prop: 'rain' }) }] },
    },
  },
  mage: {
    name: 'Ovidia Crane', title: 'The Archmage', element: 'arcane', color: '#ff62e4', hp: 900, speed: 0.091, lightRange: 8, stack: { name: 'Echo', per: 0, on: 'echo', max: 3 },
    trait: 'Echo: every third ability is cast twice over. Watch the marks under her health.',
    blurb: 'Read every book in the lighthouse, then wrote the ones that were missing.',
    bot: { q: 11, e: 3.4, r: 9, f: 11, far: 5 },
    moves: {
      l1: { total: 28, chain: 17, events: [{ at: 9, ...shot('spark', 0.32, 0.38, 19, 33, 17, 0.05) }] },
      l2: { total: 28, chain: 17, events: [{ at: 9, ...shot('spark', 0.32, 0.38, 19, 33, 17, 0.05) }] },
      l3: { total: 44, chain: 44, events: [{ at: 16, ...shot('seeker', 0.32, 0.5, 21, 56, 30, 0.18, { heavy: 1 }) }] },
      q: { name: 'Seeker', text: 'A bolt that follows the foe around the ring.', cd: 270, total: 36, events: [{ at: 13, ...shot('seeker', 0.19, 0.5, 90, 82, 28, 0.1, { home: 0.075 }) }] },
      e: { name: 'Elsewhere', text: 'Step 6 m in any direction without crossing the space between. A rune goes off where she stood.', cd: 480, total: 30, safe: [0, 16], events: [{ at: 4, ...zone('self', 2.1, 26, 84, 32, { push: 0.12, heavy: 1, fx: 'arcaneNova' }) }, { at: 5, do: 'blink', dist: 6 }, fx(6, 'arcaneStep', 'self')] },
      r: { name: 'Rune Cage', text: 'Draw a circle under the foe. When it closes, they can\'t leave it for over a second.', cd: 600, total: 36, events: [{ at: 12, ...zone('foe', 2, 34, 68, 12, { root: 80, heavy: 1, fx: 'arcaneCage' }) }] },
      f: { name: 'Five Workings', text: 'Fire, ice, lightning, stone and her own, one after another.', ult: 1, total: 126, safe: [0, 108], events: [['wickMeteor', 70, { burn: 2 }], ['frostSpike', 66, { chill: 2 }], ['hourRod', 70, {}], ['bellToll', 66, { lift: 30 }], ['arcaneNova', 120, { push: 0.3, down: 1 }]].map(([f, d, o], i) => ({ at: 12 + i * 19, ...zone('foe', 2.1, 30, d, 34, { heavy: 1, fx: f, ...o }) })) },
    },
  },
  tide: {
    name: 'Marlo Finch', title: 'The Tidecaller', element: 'tide', color: '#2fb8ef', hp: 1080, speed: 0.09,
    trait: 'Soaked: his abilities soak the foe for 4 s. Soaked foes take 12% more damage and are thrown half as far again.',
    blurb: 'The lake does what he says, mostly. He carries a trident for the times it doesn\'t.',
    bot: { q: 7.5, e: 10, r: 5.8, f: 9 },
    moves: {
      l1: { total: 28, chain: 15, events: [step(0.07, 8), { at: 8, ...line(3.1, 0.6, 43, 20, 0.07) }] },
      l2: { total: 28, chain: 15, events: [step(0.07, 8), { at: 8, ...line(3.1, 0.6, 43, 20, 0.07) }] },
      l3: { total: 46, chain: 46, events: [step(0.07, 13), { at: 16, ...arc(3.3, -0.1, 70, 34, 0.2, { heavy: 1 }) }] },
      q: { name: 'Breaker', text: 'A wave as wide as a door rolls out and carries the foe with it.', cd: 330, total: 42, events: [{ at: 14, ...shot('wave', 0.21, 1.25, 42, 84, 28, 0.36, { soak: 240 }) }] },
      e: { name: 'Geyser', text: 'The floor under the foe gives a short warning, then throws them into the air.', cd: 510, total: 36, events: [{ at: 12, ...zone('foe', 1.7, 40, 116, 56, { lift: 50, soak: 240, heavy: 1, fx: 'tideGeyser' }) }] },
      r: { name: 'Riptide', text: 'Become the current for 6 m: untouchable, and it cuts whatever it passes through.', cd: 450, total: 36, safe: [2, 20], ride: [3, 24], events: [{ at: 5, do: 'move', speed: 0.5, ticks: 12 }, { at: 8, ...line(6.2, 0.95, 80, 28, 0.03, { soak: 240 }) }] },
      f: { name: 'Spring Tide', text: 'Three great waves, each bigger than the last thing you dodged.', ult: 1, total: 120, safe: [0, 100], turn: 0.05, events: [0, 1, 2].map(i => ({ at: 20 + i * 27, ...shot('wave', 0.24, 1.9, 48, i === 2 ? 150 : 100, 36, i === 2 ? 0.4 : 0.14, { soak: 240, heavy: 1, down: i === 2 ? 1 : 0, big: 1 }) })) },
    },
  },
  debt: {
    name: 'Sable Rourke', title: 'The Red Debt', element: 'blood', color: '#ff3d52', hp: 1140, speed: 0.091, rage: 0.45,
    trait: 'Interest: the less health she has, the harder she hits, up to +45%. Her abilities are paid for in health.',
    blurb: 'Borrowed a sword from something under the lake. It collects.',
    bot: { q: 7.5, e: 7, r: 6, f: 3.6 },
    moves: {
      l1: { total: 34, chain: 19, events: [step(0.06, 11, 1.8), { at: 11, ...arc(3.2, 0.1, 53, 24, 0.07) }] },
      l2: { total: 34, chain: 19, events: [step(0.06, 11, 1.8), { at: 11, ...arc(3.2, 0.1, 50, 23, 0.07) }] },
      l3: { total: 52, chain: 52, events: [step(0.07, 16, 1.8), { at: 20, ...arc(3.4, 0.1, 82, 38, 0.18, { heavy: 1 }) }] },
      q: { name: 'Red Arc', text: 'Costs 22 health. A crescent off the edge of the blade.', cd: 270, total: 38, events: [{ at: 8, do: 'pay', hp: 22 }, { at: 12, do: 'shoot', speed: 0.3667, radius: 0.95, life: 30, dmg: 100, stun: 28, push: 0.14, fx: 'debtCut' }] },
      e: { name: 'Open Vein', text: 'Costs 50 health. For 5 s, everything that lands gives 30% of it back.', cd: 780, total: 26, events: [{ at: 6, do: 'pay', hp: 50 }, fx(4, 'debtVein', 'follow'), { at: 8, do: 'buff', kind: 'vamp', ticks: 300 }] },
      r: { name: 'Collect', text: 'Costs 18 health. Run the foe down, up to 7 m, and take what is owed.', cd: 480, total: 44, armor: [4, 22], events: [{ at: 3, do: 'pay', hp: 18 }, { at: 5, do: 'move', speed: 0.44, ticks: 15, dir: 'foe', stop: 1.5 }, { at: 20, ...arc(3, 0, 94, 36, -0.03, { heavy: 1 }) }, fx(18, 'debtBurst', 'self')] },
      f: { name: 'Paid in Full', text: 'Six cuts that walk the foe across the ring, and a seventh that ends the account.', ult: 1, total: 116, safe: [0, 96], turn: 0.08, events: [...[0, 1, 2, 3, 4, 5].flatMap(i => [step(0.12, 9, 1.6, 10 + i * 11), { at: 18 + i * 11, ...arc(3.6, -0.2, 36, 22, 0.03) }]), fx(84, 'debtBurst', 'self'), { at: 88, ...ring(4, 140, 42, 0.3, { heavy: 1, down: 1 }) }] },
    },
  },
  tin: {
    name: 'Lettie Marsh', title: 'The Tinker', element: 'tin', color: '#ff9270', hp: 900, speed: 0.09, machines: 1,
    trait: 'Spare Parts: her machines keep working while she fights, and their hits fill her ultimate twice as fast.',
    blurb: 'Repairs the harbour\'s music boxes. These ones don\'t play music.',
    bot: { q: 10, e: 5, r: 3, f: 12, far: 4 },
    moves: {
      l1: { total: 29, chain: 16, events: [step(0.07, 9, 1.5), { at: 9, ...arc(2.6, 0.2, 43, 21, 0.06) }] },
      l2: { total: 29, chain: 16, events: [step(0.07, 9, 1.5), { at: 9, ...arc(2.6, 0.2, 43, 21, 0.06) }] },
      l3: { total: 46, chain: 46, events: [step(0.07, 14, 1.5), { at: 17, ...arc(2.8, 0.1, 72, 36, 0.2, { heavy: 1 }) }] },
      q: { name: 'Sentry', text: 'Set down a wind-up sentry. It turns to the foe and fires ten bolts over 7 s.', cd: 600, total: 34, events: [{ at: 14, ...zone('ahead', 0, 24, 0, 0, { dist: 1.1, every: 42, count: 10, max: 2, prop: 'sentry', fire: { look: 'rivet', speed: 0.3, radius: 0.32, life: 42, dmg: 17, stun: 7, push: 0.03 } }) }] },
      e: { name: 'Spring Mine', text: 'Toss a mine 3 m ahead. Up to three wait there until someone comes close.', cd: 300, total: 30, events: [{ at: 10, ...zone('ahead', 2, 30, 82, 42, { dist: 3, trap: 1.1, life: 1200, max: 3, lift: 30, heavy: 1, push: 0.1, prop: 'mine', fx: '' }) }] },
      r: { name: 'Rocket Boots', text: 'Blast off 6 m in any direction and scorch whoever is standing there.', cd: 420, total: 28, safe: [0, 16], events: [{ at: 2, ...ring(2.4, 74, 34, 0.24, { heavy: 1 }) }, fx(1, 'tinBlast', 'self'), { at: 3, do: 'move', speed: 0.42, ticks: 14, dir: 'input' }] },
      f: { name: 'Everything at Once', text: 'Ten rockets, each with its own opinion about how to reach the foe.', ult: 1, total: 104, safe: [0, 90], turn: 0.05, events: ['l3', 'r3', 'l2', 'r2', 'l1', 'r1', 'l3', 'r3', 'a0', 'a0'].map((k, i) => ({ at: 16 + i * 7, ...shot('rocket', 0.24, 0.55, 80, 37, 16, 0.05, { angle: TURN[k], home: 0.07, heavy: i > 8 ? 1 : 0 }) })) },
    },
  },
  shade: {
    name: 'Silas Quill', title: 'The Nightglass', element: 'shade', color: '#9fabe6', hp: 960, speed: 0.106, backstab: 0.35,
    trait: 'Blind Side: anything that hits the foe from behind deals 35% more.',
    blurb: 'Nobody has seen him walk into a room. He is usually already in it.',
    bot: { q: 9, e: 5, r: 8, f: 9 },
    moves: {
      l1: { total: 22, chain: 12, events: [step(0.09, 7, 1.3), { at: 7, ...arc(2.3, 0.3, 34, 18, 0.03) }] },
      l2: { total: 22, chain: 12, events: [step(0.09, 7, 1.3), { at: 7, ...arc(2.3, 0.3, 34, 18, 0.03) }] },
      l3: { total: 36, chain: 36, events: [step(0.1, 12, 1.3), { at: 12, ...arc(2.4, 0.1, 58, 32, 0.14, { heavy: 1 }) }] },
      q: { name: 'Glass Knife', text: 'Throw a knife. If it hits, he is already behind them.', cd: 360, total: 28, events: [{ at: 9, ...shot('knife', 0.5, 0.34, 22, 58, 36, 0, { blink: 1.6 }) }] },
      e: { name: 'Smoke Double', text: 'Vanish for a second and move freely. The double left behind bursts.', cd: 660, total: 66, safe: [2, 60], hide: [4, 58], drift: 0.13, events: [fx(2, 'shadePuff', 'self'), { at: 3, ...zone('self', 2.4, 50, 82, 34, { push: 0.1, heavy: 1, prop: 'double', fx: 'shadePuff' }) }, { at: 58, do: 'buff', kind: 'edge', ticks: 180 }, fx(56, 'shadePuff', 'self')] },
      r: { name: 'Trade Places', text: 'Swap places with the foe, up to 9 m away, and leave them facing the wrong way.', cd: 540, total: 28, safe: [0, 14], events: [fx(6, 'shadePuff', 'self'), { at: 8, do: 'swap', len: 9, width: 1.4 }, fx(9, 'shadePuff', 'self')] },
      f: { name: 'Hundred Cuts', text: 'He is on every side of them at once.', ult: 1, total: 112, safe: [0, 104], events: [...[[0, 1.6], [1.4, -0.8], [-1.4, -0.8], [0.9, 1.3], [0.2, -1.6], [-1.6, 0.3], [1.6, 0.2], [-0.9, 1.3]].flatMap((off, i) => [{ at: 12 + i * 9, do: 'flit', off, len: 9 }, { at: 14 + i * 9, ...ring(2.1, 33, 24, 0) }]), { at: 86, do: 'behind', dist: 1.5, len: 9 }, fx(84, 'shadePuff', 'self'), { at: 92, ...ring(2.4, 116, 40, 0.24, { heavy: 1, down: 1 }) }] },
    },
  },
  dawn: {
    name: 'Amiel Thorne', title: 'The Dawnward', element: 'dawn', color: '#fff0b0', hp: 980, speed: 0.085, grace: 110,
    trait: 'Second Dawn: the first blow that would knock him out leaves him standing with 110 health instead.',
    blurb: 'Keeps the last watch of the night. Morning has never once been late.',
    bot: { q: 9.5, e: 5, r: 6, f: 4.6 },
    moves: {
      l1: { total: 33, chain: 18, events: [step(0.06, 10, 1.5), { at: 10, ...arc(2.7, 0.2, 46, 23, 0.07) }] },
      l2: { total: 33, chain: 18, events: [step(0.06, 10, 1.5), { at: 10, ...arc(2.7, 0.2, 46, 23, 0.07) }] },
      l3: { total: 50, chain: 50, events: [step(0.06, 15, 1.5), { at: 19, ...arc(2.9, 0.2, 76, 38, 0.18, { heavy: 1 }) }] },
      q: { name: 'Dawn Spear', text: 'Throw a spear of first light.', cd: 300, total: 40, events: [{ at: 15, ...shot('spear', 0.36, 0.5, 32, 92, 30, 0.14) }] },
      e: { name: 'Hallowed Ground', text: 'Bless the floor for 4 s: it heals him and burns anyone else on it.', cd: 840, total: 34, events: [{ at: 12, ...zone('self', 2.8, 12, 13, 0, { every: 30, count: 8, heal: 13, prop: 'halo', fx: 'dawnGround' }) }] },
      r: { name: 'Shield First', text: 'Charge 6 m behind the shield. Nothing stops it and it stuns.', cd: 540, total: 48, armor: [2, 26], events: [{ at: 5, do: 'move', speed: 0.34, ticks: 18, stop: 1.2 }, { at: 23, ...arc(2.2, 0.2, 80, 48, 0.12, { heavy: 1 }) }] },
      f: { name: 'Daybreak', text: 'The sun comes up early, exactly where the foe is standing. Gives him 90 health.', ult: 1, total: 114, safe: [0, 92], events: [fx(36, 'dawnRing', 'self'), { at: 40, do: 'heal', hp: 90 }, { at: 42, ...ring(4, 110, 44, 0.02, { heavy: 1 }) }, { at: 50, ...zone('foe', 2.5, 28, 190, 44, { push: 0.1, heavy: 1, down: 1, fx: 'dawnColumn' }) }] },
    },
  },
};
