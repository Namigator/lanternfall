// Computer opponent: reads the match state and returns the same button bits a player would press.
// Interface: createBot(level 0..2, seed) -> (state, side) => input. Runs outside the rules, so it may use its own random numbers.
import { BTN, aimBits } from './sim.js';
import { FIGHTERS, RULES } from '../data/fighters.js';

const LEVELS = [{ react: 26, guard: 0.22, attack: 0.35, ult: 0.3 }, { react: 15, guard: 0.5, attack: 0.65, ult: 0.7 }, { react: 8, guard: 0.78, attack: 0.95, ult: 1 }];
/** How close each ability needs the foe: the first five here, the others next to their moves (`bot`). */
const FIRST = { q: { wick: 10, hour: 5.8, kite: 9.5, bell: 7.5, moth: 7.6 }, e: { wick: 5.4, hour: 12, kite: 2.4, bell: 99, moth: 5 }, r: { wick: 2.8, hour: 0, kite: 99, bell: 6.8, moth: 11 }, f: { wick: 14, hour: 11, kite: 9.5, bell: 4.2, moth: 12 } };

const RANGE = Object.fromEntries(['q', 'e', 'r', 'f'].map(k => [k, Object.fromEntries(Object.entries(FIGHTERS).map(([id, d]) => [id, d.bot?.[k] ?? FIRST[k][id]]))]));

export function createBot(level = 1, seed = 7) {
  const L = LEVELS[level]; let r = seed >>> 0 || 1, wait = 0, aim = 0, look = 0, plan = 0, hold = 0, strafe = 0;
  const rnd = () => { r ^= r << 13; r ^= r >>> 17; r ^= r << 5; return (r >>> 0) / 4294967296; };
  const go = (bits, ticks = 2) => { plan = bits; hold = ticks; return bits; };
  const think = (s, side) => {
    if (s.phase !== 'fight') return 0;
    const me = s.f[side], foe = s.f[1 - side], d = Math.sqrt((foe.x - me.x) ** 2 + (foe.z - me.z) ** 2), id = me.id, far = FIGHTERS[id].bot?.far ?? 0, swing = FIGHTERS[id].lightRange ? FIGHTERS[id].lightRange - 2 : 2.9;
    if (me.act === 'hurt' && !me.locked && me.stamina >= RULES.escapeCost && rnd() < L.guard * 0.06) return go(BTN.DODGE | strafe);
    if (hold > 0) { hold--; return plan; }
    if (--wait > 0) return plan & (BTN.FWD | BTN.BACK | BTN.LEFT | BTN.RIGHT);
    wait = Math.max(3, Math.round(L.react * (0.6 + rnd() * 0.8)));
    if (strafe === 0 || rnd() < 0.2) strafe = rnd() < 0.5 ? BTN.LEFT : BTN.RIGHT;
    const threat = foe.act in FIGHTERS[foe.id].moves && foe.t < 26 && d < 4.2, shot = s.shots.some(o => o.who !== side && Math.sqrt((o.x - me.x) ** 2 + (o.z - me.z) ** 2) < 4);
    const zone = s.zones.some(o => o.who !== side && Math.sqrt((o.x - me.x) ** 2 + (o.z - me.z) ** 2) < o.radius + 0.6);
    if (zone && rnd() < L.guard + 0.2) return go(BTN.DODGE | strafe);
    if (threat && id === 'hour' && me.cd[2] <= 0 && rnd() < L.guard) return go(BTN.R);
    if ((threat || shot) && rnd() < L.guard) return rnd() < 0.35 && me.stamina > 40 ? go(BTN.DODGE | strafe) : go(BTN.GUARD, 14 + (rnd() * 14 | 0));
    const open = foe.act === 'hurt' || (foe.act in FIGHTERS[foe.id].moves && foe.t > 24), keen = L.attack + (open ? 0.3 : 0);
    if (me.meter >= 100 && d < RANGE.f[id] && (open || rnd() < 0.4) && rnd() < L.ult) return go(BTN.ULT);
    if (rnd() < keen) for (const [k, bit, slot] of rnd() < 0.5 ? [['q', BTN.Q, 0], ['e', BTN.E, 1], ['r', BTN.R, 2]] : [['r', BTN.R, 2], ['e', BTN.E, 1], ['q', BTN.Q, 0]]) if (me.cd[slot] <= 0 && d < RANGE[k][id] && rnd() < 0.55) return go(bit | (d > 3 ? BTN.FWD : strafe));
    if (d < swing && (me.act === 'l1' || me.act === 'l2')) { wait = 4; return go(BTN.LIGHT, 1); }
    if (d < swing && rnd() < keen * (far ? 0.75 : 1)) return go(BTN.LIGHT, 1);
    if (far && d < far) return plan = rnd() < 0.55 ? BTN.BACK | strafe : strafe;
    if (d > Math.max(6, far + 2)) return plan = BTN.FWD | (rnd() < 0.3 ? strafe : 0);
    return plan = rnd() < 0.62 ? BTN.FWD : rnd() < 0.7 ? strafe : BTN.BACK | strafe;
  };
  // Weaker bots look at where the opponent was a moment ago.
  return (s, side) => { const a = s.f[side], b = s.f[1 - side]; if (--look <= 0) { look = [14, 6, 1][level]; aim = aimBits(b.x - a.x, b.z - a.z); } return think(s, side) | aim; };
}
