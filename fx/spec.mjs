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
  // ---- Version 10. `with` layers more components into the same effect, which is how the new ones are made.
  // Orla Penn: gravity
  gravWell:    { component: 'shadow-vortex', from: [-1, 0.5, 0], to: [0, 0.5, 0], knobs: { radius: 3.4, pull: 7, swirl: 9, wisps: 150, core: 1.5 }, tint: '#6878FF', cut: 186 },
  gravShut:    { component: 'light-pulse', from: [0, 1, 0], to: [0, 0.4, 0], knobs: { rays: 18, length: 1.8, halo: 2.6 }, with: [{ component: 'earth-gravel', knobs: { stones: 8, size: 0.2, force: 4 } }], tint: '#6878FF', cut: 100 },
  gravLift:    { component: 'earth-gravel', from: [-1, 0, 0], to: [0, 0, 0], knobs: { stones: 16, size: 0.22, force: 5.5, spread: 2.2, dust: 6 }, with: [{ component: 'light-cone', knobs: { rays: 16, length: 2.6 } }], tint: '#8C98FF', cut: 130 },
  gravMoon:    { component: 'energy-orb', from: [0, 13, 0], to: [0, 0.6, 0], knobs: { travel: 60, core: 1.7, trail: 0.4, width: 0.9, impact: 150, ring: 7, bend: 0 }, with: [{ component: 'earth-heavy', knobs: { stones: 7, size: 0.6 }, delay: 58 }], tint: '#7A86FF' },
  // Joss Arden: force
  forcePalm:   { component: 'force-lance', from: [0, 1.2, 0], to: [4.6, 1.1, 0], knobs: { flight: 8, width: 0.3, helix: 0.4, sparks: 50, shock: 1.6, light: 40 }, tint: '#FF5FA8', cut: 90 },
  forceBloom:  { component: 'light-pulse', from: [0, 1, 0], to: [0, 0.9, 0], knobs: { rays: 26, length: 1.6, halo: 2.4 }, tint: '#FF6FB4', cut: 90 },
  // Eira Holt: frost
  frostField:  { component: 'ice-fan', from: [-1, 0, 0], to: [0, 0, 0], knobs: { count: 12, height: 0.7, spread: 2.4, frost: 34 } },
  frostSpike:  { component: 'ice-eruption', from: [-1, 0, 0], to: [0, 0, 0], knobs: { count: 11, height: 3, spread: 1.3 } },
  frostBurst:  { component: 'ice-shards', from: [-1, 0, 0], to: [0, 0.6, 0], knobs: {}, with: [{ component: 'impact-flash', knobs: { 'colour-main': '#7FDCFF', 'colour-sparks': '#E8FBFF', 'colour-flash': '#BFF0FF' } }] },
  // Wren Talloway: bow
  bowDraw:     { component: 'charge-up', from: [0, 1.3, 0], to: [2, 1.3, 0], knobs: { motes: 60, radius: 1.2, core: 0.5 }, tint: '#E8F060', cut: 60 },
  // Ovidia Crane: arcane
  arcaneStep:  { component: 'shadow-puff', from: [0, 1, 0], to: [0, 1.1, 0], knobs: { radius: 1.0, density: 16 }, with: [{ component: 'light-pulse', knobs: { rays: 14, length: 1.2, halo: 1.2 } }], tint: '#FF4FDC', cut: 100 },
  arcaneNova:  { component: 'charge-tethers', from: [0, 0.8, 0], to: [0, 0.6, 0], knobs: { motes: 34, radius: 2 }, with: [{ component: 'energy-needle', knobs: { travel: 24, impact: 110, ring: 4 } }], tint: '#FF4FDC', cut: 120 },
  arcaneCage:  { component: 'light-cone', from: [0, 1, 0], to: [0, 0.1, 0], knobs: { rays: 30, length: 2.8, halo: 2.4 }, with: [{ component: 'charge-tethers', knobs: { radius: 2, tethers: 7, jagged: 0.12 } }], tint: '#FF62E4', cut: 130 },
  // Marlo Finch: tide
  tideGeyser:  { component: 'fountain', from: [0, 0, 0], to: [0, 1, 0], knobs: { flow: 420, height: 8, spread: 0.16 }, cut: 110 },
  // Sable Rourke: blood
  debtCut:     { component: 'slash-crescent', from: [0, 1.1, 0], to: [11, 1.1, 0], knobs: { travel: 30, 'colour-main': '#FF2038', length: 2.8, angle: 0.5 } },
  debtVein:    { component: 'charge-up', from: [0, 1.1, 0], to: [0, 1.2, 0], knobs: { motes: 120, radius: 1.7, core: 0.7 }, with: [{ component: 'shadow-puff', knobs: { radius: 1.2, density: 16 } }], tint: '#FF1C38', cut: 90 },
  debtBurst:   { component: 'shadow-puff', from: [-1, 0, 0], to: [0, 1, 0], knobs: { radius: 1.8, density: 24 }, with: [{ component: 'light-pulse', knobs: { rays: 26, length: 2.2, halo: 1.6 } }], tint: '#FF2038', cut: 100 },
  // Lettie Marsh: tin
  tinBlast:    { component: 'fire-burst', from: [0, 0.2, 0], to: [0, 2.0, 0], knobs: {}, with: [{ component: 'earth-gravel', knobs: { stones: 5, size: 0.18 } }], cut: 90 },
  // Silas Quill: shade
  shadePuff:   { component: 'shadow-puff', from: [0, 1, 0], to: [0, 1.0, 0], knobs: { 'colour-main': '#7684C8', radius: 1.5, density: 30 } },
  // Amiel Thorne: dawn
  dawnGround:  { component: 'light-blessing', from: [0, 1.4, 0], to: [0, 0.5, 0], knobs: { rays: 16, halo: 5.2, motes: 120 } },
  dawnRing:    { component: 'light-pulse', from: [0, 1, 0], to: [0, 0.5, 0], knobs: { rays: 40, length: 3.6, halo: 5 } },
  dawnColumn:  { component: 'holy-light', from: [0, 3, 0], to: [0, 0.6, 0], knobs: { rays: 110, length: 9, core: 2.2, halo: 4.6 }, with: [{ component: 'light-cone', knobs: { rays: 40, length: 7, halo: 3 } }] },
  hitGravity:  { component: 'impact-flash', from: [-1, 0, 0], to: [0, 0, 0], knobs: { 'colour-main': '#4F60FF', 'colour-sparks': '#D6DCFF', 'colour-flash': '#8C98FF' } },
  hitForce:    { component: 'impact-flash', from: [-1, 0, 0], to: [0, 0, 0], knobs: { 'colour-main': '#FF3F98', 'colour-sparks': '#FFD6EA', 'colour-flash': '#FF8CC4' } },
  hitFrost:    { component: 'impact-flash', from: [-1, 0, 0], to: [0, 0, 0], knobs: { 'colour-main': '#6FD8FF', 'colour-sparks': '#F0FDFF', 'colour-flash': '#BFF0FF' } },
  hitBow:      { component: 'impact-flash', from: [-1, 0, 0], to: [0, 0, 0], knobs: { 'colour-main': '#D8E030', 'colour-sparks': '#FDFFC8', 'colour-flash': '#F0F480' } },
  hitArcane:   { component: 'impact-flash', from: [-1, 0, 0], to: [0, 0, 0], knobs: { 'colour-main': '#F030D0', 'colour-sparks': '#FFD4F8', 'colour-flash': '#FF7CEC' } },
  hitTide:     { component: 'impact-flash', from: [-1, 0, 0], to: [0, 0, 0], knobs: { 'colour-main': '#129CE0', 'colour-sparks': '#D4F2FF', 'colour-flash': '#6CD0F8' } },
  hitBlood:    { component: 'impact-flash', from: [-1, 0, 0], to: [0, 0, 0], knobs: { 'colour-main': '#F0102C', 'colour-sparks': '#FFC0C4', 'colour-flash': '#FF5C68' } },
  hitTin:      { component: 'impact-flash', from: [-1, 0, 0], to: [0, 0, 0], knobs: { 'colour-main': '#F0602C', 'colour-sparks': '#FFE0C8', 'colour-flash': '#FFA078' } },
  hitShade:    { component: 'impact-flash', from: [-1, 0, 0], to: [0, 0, 0], knobs: { 'colour-main': '#5C6CC0', 'colour-sparks': '#DCE2FF', 'colour-flash': '#98A4E0' } },
  hitDawn:     { component: 'impact-flash', from: [-1, 0, 0], to: [0, 0, 0], knobs: { 'colour-main': '#F0B820', 'colour-sparks': '#FFFBE0', 'colour-flash': '#FFE890' } },
};
