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
  mothHook: { from: 10, bound: 1, dim: 2 }, mothTether: { from: 5, bound: 1 }, mothRing: { impact: 36 }, mothBloom: { from: 60, dim: 1.5 }, mothVeil: { from: 6 }, mothEclipse: { from: 43, dim: 2.2 },
};
export const HIT_FX = { fire: 'hitFire', storm: 'hitStorm', wind: 'hitWind', bronze: 'hitBronze', dusk: 'hitDusk' };
/** Played in slow time around the caster during an ultimate's freeze. */
export const ULT_FX = { fire: 'wickRingB', storm: 'hourWind', wind: 'kiteWhirl', bronze: 'bellRing', dusk: 'mothVeil' };
