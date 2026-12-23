// Effects of Lanternfall: which VFX Studio component each one starts from, its knobs and where it is aimed.
// Interface: read by tools/bake-fx.ts. Units are meters and 60 Hz ticks; every effect is authored from the origin
// toward +X and turned in the game. `cut` ends the bake early, `drop` removes layers by node id, `tint` gives
// every colour one hue and keeps its brightness (the Colour knob leaves some layers behind).
export const FX = {
  // Tamsin Wick: lamplight
  wickFlare:   { component: 'fireball-sim', from: [0, 1.25, 0], to: [12, 1.1, 0], knobs: { travel: 48, smoke: 0.5 } },
  wickBurn:    { component: 'flamethrower', from: [0, 1.2, 0], to: [6, 1.0, 0], knobs: { burn: 54 }, drop: /barrel|steel|nozzle|prop/i },
  wickRing:    { component: 'fire-burst', from: [0, 0.2, 0], to: [0, 2.6, 0], knobs: {} },
  wickRingB:   { component: 'light-pulse', from: [0, 0.6, 0], to: [0, 0.25, 0], knobs: { 'colour-shift': '#FF8A2A' } },
  wickMeteor:  { component: 'fireball-sim', from: [-4, 10, 0], to: [0, 0.2, 0], knobs: { travel: 30 } },
  // Corvin Hale: storm
  hourDash:    { component: 'arc-beam', from: [0, 1.0, 0], to: [6, 1.0, 0], knobs: {}, cut: 26 },
  hourRod:     { component: 'lightning-strike', from: [0, 9, 0], to: [0, 0.05, 0], knobs: {} },
  hourWind:    { component: 'charge-tethers', from: [0, 1.1, 0], to: [2, 1.1, 0], knobs: {} },
  hourLance:   { component: 'arcane-lance', from: [0, 1.2, 0], to: [14, 1.1, 0], knobs: {}, tint: '#2E7BFF' },
  // Isolde Fenn: wind
  kiteCut:     { component: 'slash-crescent', from: [0, 1.1, 0], to: [11, 1.1, 0], knobs: { travel: 30, 'colour-main': '#2FE0B0', length: 2.4 } },
  kiteWhirl:   { component: 'wind-whirl', from: [0, 0.4, 0], to: [0, 2.4, 0], knobs: { 'colour-main': '#5FF0CC', 'colour-sparks': '#C8FFF0', width: 2.3, streaks: 70, wisps: 34 } },
  kiteStep:    { component: 'wind-cut', from: [0, 1.0, 0], to: [6, 1.0, 0], knobs: { 'colour-main': '#5FF0CC', 'colour-sparks': '#C8FFF0', width: 0.5, streaks: 150, wisps: 14 } },
  // Bram Oster: bronze and stone
  bellToll:    { component: 'earth-upheaval', from: [-1, 0, 0], to: [0, 0, 0], knobs: { stones: 10, size: 0.6 } },
  bellSlam:    { component: 'earth-heavy', from: [-1, 0, 0], to: [0, 0, 0], knobs: {} },
  bellSkin:    { component: 'light-blessing', from: [0, 1.4, 0], to: [0, 0.9, 0], knobs: { 'colour-shift': '#E0983A' } },
  bellRing:    { component: 'light-pulse', from: [0, 1, 0], to: [0, 0.3, 0], knobs: { 'colour-shift': '#FFC060' } },
  // Nerys Vole: dusk
  mothHook:    { component: 'shadow-tendril', from: [0, 1.1, 0], to: [8, 1.0, 0], knobs: { 'colour-main': '#B48CFF', radius: 1.3, density: 34 } },
  mothTether:  { component: 'arc-beam', from: [0, 1.1, 0], to: [8, 1.0, 0], knobs: { jagged: 0.07, width: 0.9, flicker: 10 }, cut: 30, tint: '#A860FF' },
  mothRing:    { component: 'light-pulse', from: [0, 1, 0], to: [0, 1.0, 0], knobs: {}, tint: '#A860FF' },
  mothVeil:    { component: 'shadow-puff', from: [0, 1, 0], to: [0, 1.0, 0], knobs: { 'colour-main': '#A484F0', radius: 1.4, density: 26 } },
  mothBloom:   { component: 'poison-caustic', from: [-1, 0, 0], to: [0, 0.1, 0], knobs: { 'colour-smoke': '#8E5AE0', 'colour-sparks': '#E3C2FF', radius: 2.1, density: 90, bubbles: 40, pops: 16 } },
  mothEclipse: { component: 'shadow-collapse', from: [-1, 0, 0], to: [0, 1.4, 0], knobs: { 'colour-main': '#A070FF', radius: 3.0, density: 44, inward: 3.2 } },
  // Contact hits, one per element, and guard/parry sparks
  hitFire:     { component: 'impact-flash', from: [-1, 0, 0], to: [0, 0, 0], knobs: { 'colour-main': '#FF5A14', 'colour-sparks': '#FFD080', 'colour-flash': '#FFB060' } },
  hitStorm:    { component: 'impact-flash', from: [-1, 0, 0], to: [0, 0, 0], knobs: { 'colour-main': '#2F86FF', 'colour-sparks': '#D2E8FF', 'colour-flash': '#8CC4FF' } },
  hitWind:     { component: 'impact-flash', from: [-1, 0, 0], to: [0, 0, 0], knobs: { 'colour-main': '#19D6A0', 'colour-sparks': '#D8FFF2', 'colour-flash': '#7DF5D2' } },
  hitBronze:   { component: 'impact-flash', from: [-1, 0, 0], to: [0, 0, 0], knobs: { 'colour-main': '#E08A1E', 'colour-sparks': '#FFE7A8', 'colour-flash': '#FFD27A' } },
  hitDusk:     { component: 'impact-flash', from: [-1, 0, 0], to: [0, 0, 0], knobs: { 'colour-main': '#8A3CFF', 'colour-sparks': '#EBD6FF', 'colour-flash': '#BE90FF' } },
  guardSpark:  { component: 'spark-burst', from: [0, 0, 0], to: [1, 0, 0], knobs: {}, cut: 45 },
};
