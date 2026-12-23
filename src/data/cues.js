// How each baked effect is cued in a fight. Ticks are the effect's own.
//   from    skip its build-up, so the visible part starts on the event
//   impact  the tick it lands on: a zone lines this up with its delay
//   bound   stops when the caster is interrupted and follows their aim
//   ahead / up  metres from the caster   dim  brightness   scale  size   speed  playback rate
export const CUES = {
  wickBurn: { bound: 1, ahead: 0.9 }, wickRing: { from: 10 }, wickRingB: { from: 34, dim: 0.6 }, wickMeteor: { impact: 30, dim: 0.55, scale: 1.3 },
  hourDash: { from: 5 }, hourWind: { bound: 1, from: 8, speed: 1.6 }, hourLance: { bound: 1 }, hourRod: { impact: 24 },
  kiteWhirl: { from: 26, bound: 1, speed: 1.3 }, kiteStep: { from: 24, speed: 1.4 },
  bellToll: { impact: 36 }, bellSlam: { from: 36, impact: 36 }, bellSkin: { from: 30 }, bellRing: { from: 34, dim: 0.7 },
  gravWell: { from: 14 }, gravShut: { impact: 46 }, gravLift: { from: 30 }, gravMoon: { impact: 88, dim: 0.7 }, forcePalm: { from: 42, bound: 1, dim: 1.4 }, forceBloom: { from: 38, dim: 1.2 },
  frostField: { impact: 34 }, frostSpike: { impact: 38 }, frostBurst: { from: 4 }, bowDraw: { bound: 1, dim: 0.3, ahead: 0.35 }, arcaneStep: { from: 22, dim: 1.4 }, arcaneNova: { impact: 52, dim: 0.8 }, arcaneCage: { impact: 40, dim: 0.8 },
  tideGeyser: { impact: 14 }, debtCut: {}, debtVein: { from: 10 }, debtBurst: { from: 34, dim: 1.3 }, tinBlast: { from: 12, dim: 0.7 }, shadePuff: { from: 16, dim: 2 },
  dawnGround: { impact: 40, dim: 0.4 }, dawnRing: { from: 34, dim: 0.8 }, dawnColumn: { impact: 40, dim: 0.6 },
  mothHook: { from: 10, bound: 1, dim: 2 }, mothTether: { from: 5, bound: 1 }, mothRing: { impact: 36 }, mothBloom: { from: 60, dim: 1.5 }, mothVeil: { from: 6 }, mothEclipse: { from: 43, dim: 2.2 },
};
export const HIT_FX = { fire: 'hitFire', storm: 'hitStorm', wind: 'hitWind', bronze: 'hitBronze', dusk: 'hitDusk', gravity: 'hitGravity', force: 'hitForce', frost: 'hitFrost', bow: 'hitBow', arcane: 'hitArcane', tide: 'hitTide', blood: 'hitBlood', tin: 'hitTin', shade: 'hitShade', dawn: 'hitDawn' };
/** Played in slow time around the caster during an ultimate's freeze. */
export const ULT_FX = { fire: 'wickRingB', storm: 'hourWind', wind: 'kiteWhirl', bronze: 'bellRing', dusk: 'mothVeil', gravity: 'gravLift', force: 'forceBloom', frost: 'frostBurst', bow: 'bowDraw', arcane: 'arcaneStep', tide: 'tideGeyser', blood: 'debtVein', tin: 'tinBlast', shade: 'shadePuff', dawn: 'dawnRing' };
