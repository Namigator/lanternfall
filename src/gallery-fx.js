// Contact sheet of effects: one row per effect, one column per tick, next to a 1.8 m stand-in.
import * as THREE from 'three';
import { FxPlayer } from './fx/FxPlayer.ts';
import { GameAssets } from './fx/assets.ts';
import { BAKED } from './fx/library.ts';
import { createPost } from './view/post.js';

export async function run(renderer, q) {
  const ids = q.get('fx').split(','), ticks = q.get('ticks').split(',').map(Number), W = innerWidth, H = innerHeight, w = Math.floor(W / ticks.length), h = Math.floor(H / ids.length);
  const manager = new THREE.LoadingManager(), sheet = document.createElement('canvas'); sheet.width = W; sheet.height = H; const g = sheet.getContext('2d');
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#0d1120'); scene.add(new THREE.HemisphereLight('#8fa0d0', '#3a3038', 0.9));
  const floor = new THREE.Mesh(new THREE.CircleGeometry(16, 48), new THREE.MeshStandardMaterial({ color: '#3a3f52', roughness: 0.9 })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const man = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.36), new THREE.MeshStandardMaterial({ color: '#66708a' })); man.position.y = 0.9; scene.add(man);
  const cam = new THREE.PerspectiveCamera(40, w / h, 0.1, 200), assets = new GameAssets(renderer, manager), fx = new FxPlayer(scene, assets), loaded = new Promise(r => { manager.onLoad = r; setTimeout(r, 8000); });
  for (const b of BAKED) fx.add(b); for (const id of ids) fx.prepare(id); await loaded;
  renderer.setSize(w, h); const post = createPost(renderer, scene, cam); post.resize(w, h);
  ids.forEach((id, r) => {
    const b = BAKED.find(x => x.id === id), reach = q.get('reach') ? Number(q.get('reach')) : { wickFlare: 12, wickBurn: 7, hourLance: 14, hourDash: 6, kiteCut: 11, kiteStep: 6, mothHook: 8 }[id] ?? 0, d = Math.max(7, reach * 1.35);
    cam.position.set(reach / 2 + d * 0.25, 2.6 + reach * 0.1, d); cam.lookAt(reach / 2, id === 'hourRod' || id === 'wickMeteor' ? 2.4 : 1, 0); fx.play(id, { pos: [0, 0, 0] }); let at = 0;
    ticks.forEach((t, c) => { for (; at < t; at++) fx.update(1, cam); post.render(); g.drawImage(renderer.domElement, c * w, r * h); g.fillStyle = '#fff'; g.font = '14px sans-serif'; g.fillText(`${id} @${t}/${b.ticks}`, c * w + 8, r * h + 18); });
    fx.stopAll();
  });
  renderer.domElement.replaceWith(sheet);
}
