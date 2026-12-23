// Development sheet: one row per move of a fighter, played by the real rules on the real stage. ?skills=<fighter>[&foe=wick][&only=q,e][&walk=1: the foe walks in]
import { Stage } from './view/stage.js';
import { createMatch, step, BTN, aimBits } from './sim/sim.js';
import { FIGHTERS } from './data/fighters.js';

const KEY = { l: BTN.LIGHT, q: BTN.Q, e: BTN.E, r: BTN.R, f: BTN.ULT };
export async function run(q) {
  const id = q.get('skills'), foe = q.get('foe') ?? 'wick', rows = q.get('only')?.split(',') ?? ['l', 'q', 'e', 'r', 'f'], cols = 6, W = innerWidth, H = innerHeight, w = W / cols, h = H / rows.length;
  const sheet = document.createElement('canvas'); sheet.width = W; sheet.height = H; const g = sheet.getContext('2d'); g.fillStyle = '#111'; g.fillRect(0, 0, W, H);
  const host = document.createElement('div'); document.body.append(host); const stage = new Stage(host), loaded = new Promise(r => { stage.manager.onLoad = r; setTimeout(r, 9000); });
  for (const x of ['guardSpark', 'hitFire', 'wickFlare', 'wickRing', 'mothVeil', 'bellToll']) stage.fx.prepare(x); await loaded; await stage.cast(id, foe);
  for (const [r, k] of rows.entries()) {
    const d = FIGHTERS[id], m = d.moves[k === 'l' ? 'l1' : k], far = k === 'l' ? (d.lightRange ? 6 : 1.9) : Math.min(5.5, (d.bot[k] ?? 5) * 0.65), s = createMatch(id, foe); stage.clear(); for (const v of stage.shown) v.fresh = true;
    while (s.phase !== 'fight') step(s, 0, 0); s.f[0].z = -far / 2; s.f[1].z = far / 2; s.f[0].meter = 100; s.f[0].hp *= 0.8;
    const close = Number(q.get('zoom') ?? 1), dist = (5.4 + far * 0.55) / close; stage.rig.update = () => { stage.camera.fov = 42; stage.camera.position.set(-dist * 0.86, 2.9 / close + 0.4, -dist * 0.42); stage.camera.lookAt(0, 1.05, 0.2); stage.camera.updateProjectionMatrix(); };
    const extra = k === 'l' ? 0 : Math.max(0, ...m.events.filter(e => e.do === 'zone' || e.do === 'shoot').map(e => e.at + Math.min(150, (e.delay ?? 0) + (e.every ?? 0) * (e.count ?? 0) + (e.fx || e.look ? 24 : 0)))), end = k === 'l' ? 80 : Math.max(m.total, extra), at = Array.from({ length: cols }, (_, i) => Math.round(end * [0.13, 0.28, 0.43, 0.6, 0.78, 0.97][i])); let c = 0;
    for (let t = 0; c < cols; t++) {
      const press = k === 'l' ? (t % 8 === 0 ? BTN.LIGHT : 0) : t === 0 ? KEY[k] : 0, held = s.freeze > 0; step(s, press | aimBits(s.f[1].x - s.f[0].x, s.f[1].z - s.f[0].z), (q.get('walk') ? BTN.FWD : 0) | aimBits(s.f[0].x - s.f[1].x, s.f[0].z - s.f[1].z));
      if (held) t--; stage.handle(s.events, s); stage.update(1 / 60, { mode: 'fight', state: s, side: 0, frozen: held });
      if (t === at[c] && !held) { stage.render(); g.drawImage(stage.renderer.domElement, c * w, r * h, w, h); g.fillStyle = '#fff'; g.font = '15px sans-serif'; g.fillText(`${id} ${k} ${m.name ?? ''} @${t}  hp ${Math.round(s.f[1].hp)}`, c * w + 8, r * h + 20); c++; }
    }
  }
  host.remove(); document.body.append(sheet);
}
