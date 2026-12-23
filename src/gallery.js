// Development page. ?poses=<fighter> shows every pose of one fighter; no argument lines up the cast;
// ?skills=<fighter> plays every move;
// ?fx=a,b&ticks=10,30 shows effects frozen at those ticks.
import * as THREE from 'three';
import { FighterView } from './view/fighter.js';
import { ORDER, FIGHTERS } from './data/fighters.js';

const q = new URLSearchParams(location.search), renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setSize(innerWidth, innerHeight); document.body.append(renderer.domElement);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#2b3350'); scene.add(new THREE.HemisphereLight('#cfd8ff', '#4a3a40', 1.6)); const sun = new THREE.DirectionalLight('#fff0dc', 2.4); sun.position.set(3, 5, 6); scene.add(sun);
const cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 100);
const base = { x: 0, y: 0, z: 0, vx: 0, vz: 0, fx: 0, fz: 1, mx: 0, mz: 0, act: 'idle', t: 0, stun: 40, over: 0, edge: 0, skin: 0 };
const put = (id, st, x, y, yaw = 0.45) => { const v = new FighterView(id, scene, { trails: false }), s = { ...base, ...st, x: 0 }; const holder = { x, fx: Math.sin(yaw), fz: Math.cos(yaw) }; for (let i = 0; i < 40; i++) v.update({ ...s, ...holder, y }, 1 / 60, { still: true }); return v; };
if (q.get('skills')) { renderer.domElement.remove(); await import('./gallery-skills.js').then(m => m.run(q)); }
else if (q.get('fx')) await import('./gallery-fx.js').then(m => m.run(renderer, q));
else {
  const id = q.get('poses');
  if (!id) { const only = q.get('only')?.split(',') ?? ORDER, back = q.get('back'); only.forEach((k, i) => put(k, {}, (i - (only.length - 1) / 2) * 1.35, 0, back ? Math.PI + 0.4 : 0.35)); const w = only.length * 1.35, d = Math.max(2.3 / 2 / Math.tan(0.262), (w + 0.6) / 2 / Math.tan(0.262) / cam.aspect); cam.position.set(0, 1.25, d); cam.lookAt(0, q.get('face') ? 1.5 : 1.0, 0); if (q.get('face')) { cam.position.set(0, 1.62, 1.75 * only.length); cam.lookAt(0, 1.56, 0); } }
  else {
    const m = FIGHTERS[id].moves, list = [{ act: 'idle' }, { act: 'run', mx: 0, mz: 0.09, t: 9 }, { act: 'guard', t: 30 }, { act: 'dodge', t: 10 }, { act: 'hurt', t: 6 }, { act: 'down', t: 20 }]; for (const k of ['l1', 'l2', 'l3', 'q', 'e', 'r', 'f']) { const at = m[k].events.find(e => e.dmg)?.at ?? 12; list.push({ act: k, t: Math.round(at * 0.5) }, { act: k, t: at + 1 }); }
    const cols = 7; list.forEach((st, i) => put(id, st, (i % cols - 3) * 2.1, -Math.floor(i / cols) * 2.5, 0.9)); cam.position.set(0, -1.5, 15.5); cam.lookAt(0, -1.5, 0);
  }
  renderer.render(scene, cam);
}
document.title = 'ready';
