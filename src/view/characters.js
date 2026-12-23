// The five fighters, modelled in code. Interface: buildFighter(id) -> { root, bones, weapon, weaponL, cloths, materials, tip, base, scale }.
// Bones: hips > spine > chest > neck > head; chest > shR/shL > elR/elL > haR/haL; hips > thR/thL > knR/knL > ftR/ftL.
// Everyone faces +Z, the right hand is on -X, and a weapon points along its own +Y out of the hand.
import * as THREE from 'three';
import { part, lathe, limb, ball, box, ring, cyl, plate, lock, meshOf, toonMaterial, outlineMaterial } from './build.js';
import { Cloth } from './cloth.js';

const PI = Math.PI, HEAD = 0.128;
const side = (n, f) => Array.from({ length: n }, (_, i) => f(i / (n - 1), i));

function shapeHead(g) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i) / HEAD, y = p.getY(i) / HEAD, z = p.getZ(i) / HEAD; const t = Math.max(0, -y);
    x *= 0.9 * (1 - 0.4 * t ** 1.7); z *= z > 0 ? 0.95 * (1 - 0.1 * t) : 1 - 0.34 * t; y *= 1.1; z += 0.1 * t * t;
    p.setXYZ(i, x * HEAD, y * HEAD, z * HEAD);
  }
  g.computeVertexNormals(); return g;
}

function faceTexture(f) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
  const eye = (cx, m) => {
    g.save(); g.translate(cx, 262); g.scale(m, 1);
    const w = f.eyeW ?? 50, h = f.eyeH ?? 44, tilt = f.tilt ?? -5;
    g.beginPath(); g.moveTo(-w, 4 - tilt); g.quadraticCurveTo(-4, -h - 6, w, -8 + tilt); g.quadraticCurveTo(w * 0.72, h * 0.75, 0, h * 0.82); g.quadraticCurveTo(-w * 0.75, h * 0.7, -w, 4 - tilt); g.closePath();
    g.fillStyle = '#fdf8f2'; g.fill(); g.save(); g.clip();
    const gr = g.createLinearGradient(0, -h, 0, h); gr.addColorStop(0, f.iris[0]); gr.addColorStop(1, f.iris[1]);
    g.fillStyle = gr; g.beginPath(); g.ellipse(2, 0, 25, 34, 0, 0, 7); g.fill();
    g.fillStyle = '#1a1020'; g.beginPath(); g.ellipse(2, 0, 10, 17, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(20,10,30,.35)'; g.fillRect(-w, -h - 6, w * 2, h * 0.62);
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(-7 * m, -14, 7, 9, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(11 * m, 14, 4, 5, 0, 0, 7); g.fill(); g.restore();
    g.strokeStyle = f.lash ?? '#1c1220'; g.lineCap = 'round'; g.lineWidth = f.lashW ?? 9; g.beginPath(); g.moveTo(-w, 4 - tilt); g.quadraticCurveTo(-4, -h - 8, w + 5, -8 + tilt); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.moveTo(-w * 0.4, h * 0.84); g.quadraticCurveTo(w * 0.3, h * 0.88, w * 0.72, h * 0.5); g.stroke();
    g.strokeStyle = f.brow; g.lineWidth = f.browW ?? 9; g.beginPath(); g.moveTo(-w * 0.9, -h - 16 + (f.stern ?? 8)); g.quadraticCurveTo(0, -h - 32, w, -h - 16 - (f.stern ?? 8) * 0.2); g.stroke();
    g.restore();
  };
  eye(162, -1); eye(350, 1);
  g.strokeStyle = f.line ?? 'rgba(110,55,50,.75)'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(258, 318); g.lineTo(251, 334); g.lineTo(259, 337); g.stroke();
  g.lineWidth = 6; g.beginPath(); g.moveTo(226, 384); g.quadraticCurveTo(256, 384 + (f.smile ?? 7), 288, 382 - (f.smile ?? 7) * 0.4); g.stroke();
  if (f.paint) f.paint(g);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

const BASE = { hips: 0.96, sh: 0.19, arm: 0.275, fore: 0.25, hip: 0.095, thigh: 0.42, shin: 0.42 };
function skeleton(d = BASE) {
  const b = {}, bone = (n, parent, x, y, z, order) => { const g = new THREE.Group(); g.position.set(x, y, z); if (order) g.rotation.order = order; parent?.add(g); b[n] = g; return g; };
  const root = bone('root', null, 0, 0, 0); bone('hips', root, 0, d.hips, 0); bone('spine', b.hips, 0, 0.1, 0); bone('chest', b.spine, 0, 0.17, 0); bone('neck', b.chest, 0, 0.27, 0); bone('head', b.neck, 0, 0.17, 0.01);
  for (const [s, m] of [['R', -1], ['L', 1]]) {
    bone(`sh${s}`, b.chest, m * d.sh, 0.2, 0, 'YXZ'); bone(`el${s}`, b[`sh${s}`], 0, -d.arm, 0); bone(`ha${s}`, b[`el${s}`], 0, -d.fore, 0);
    bone(`th${s}`, b.hips, m * d.hip, -0.04, 0, 'YXZ'); bone(`kn${s}`, b[`th${s}`], 0, -d.thigh, 0); bone(`ft${s}`, b[`kn${s}`], 0, -d.shin, 0);
  }
  return b;
}

/** The body under the costume. `c`: skin, top, pants, boots, glove colours; `w`: shoulder and limb width. */
function body(c, w = 1, chest = 0) {
  const limbs = {};
  for (const s of ['R', 'L']) {
    limbs[`sh${s}`] = [part(c.sleeve ?? c.top, limb(0.062 * w, 0.05 * w, 0.27, 0.004))];
    limbs[`el${s}`] = [part(c.fore ?? c.sleeve ?? c.top, limb(0.05 * w, 0.038 * w, 0.23, 0.006))];
    limbs[`ha${s}`] = [part(c.glove ?? c.skin, box(0.052 * w, 0.085, 0.078 * w, 0.02), { p: [0, -0.045, 0.004] }), part(c.glove ?? c.skin, limb(0.014 * w, 0.011 * w, 0.045), { p: [s === 'R' ? 0.026 : -0.026, -0.03, 0.03], r: [-0.7, 0, 0] })];
    limbs[`th${s}`] = [part(c.pants, limb(0.092 * w, 0.064 * w, 0.42, 0.006))];
    limbs[`kn${s}`] = [part(c.pants, limb(0.064 * w, 0.045 * w, 0.4, 0.012)), part(c.boots, lathe([[0.056 * w, -0.43], [0.066 * w, -0.32], [0.082 * w, -0.17], [0.09 * w, -0.13], [0.07 * w, -0.118]], 16))];
    limbs[`ft${s}`] = [part(c.boots, box(0.088 * w, 0.075, 0.23, 0.032), { p: [0, -0.025, 0.045] }), part(c.sole ?? '#1a1418', box(0.092 * w, 0.022, 0.236, 0.008), { p: [0, -0.06, 0.045] })];
  }
  return {
    hips: [part(c.pants, ball(0.13 * w), { s: [1.08, 0.82, 0.86], p: [0, 0.0, 0] })],
    spine: [part(c.top, lathe([[0.118 * w, -0.08], [0.108 * w, 0.02], [0.118 * w, 0.12], [0.14 * w, 0.2]], 20), { s: [1.08, 1, 0.78] })],
    chest: [part(c.top, lathe([[0.122 * w, -0.06], [0.152 * w, 0.06], [0.168 * w, 0.15], [0.15 * w, 0.22], [0.09, 0.27], [0.05, 0.285]], 22), { s: [1.14, 1, 0.76] }), chest && part(c.top, ball(0.075), { p: [-0.06, 0.09, 0.075], s: [1, 0.95, 0.85 * chest] }), chest && part(c.top, ball(0.075), { p: [0.06, 0.09, 0.075], s: [1, 0.95, 0.85 * chest] })],
    neck: [part(c.skin, cyl(0.043 * Math.sqrt(w), 0.05 * w, 0.14), { p: [0, 0.04, 0] })],
    head: [part(c.skin, shapeHead(new THREE.SphereGeometry(HEAD, 32, 26))), part(c.skin, ball(0.026), { p: [-0.115, -0.012, -0.008], s: [0.45, 1, 0.75] }), part(c.skin, ball(0.026), { p: [0.115, -0.012, -0.008], s: [0.45, 1, 0.75] })],
    ...limbs,
  };
}
const add = (b, bone, ...parts) => b[bone].push(...parts.flat(Infinity));
/** Skull cap of hair: the head shape a little larger, without the face. */
const cap = (color, k = 1.07, low = 0.62) => part(color, shapeHead(new THREE.SphereGeometry(HEAD, 28, 20, PI, PI * 2, 0, PI * low)), { s: [k * 1.02, k, k], p: [0, 0.006, -0.012] });
/** Coat skirt: open at the front, flared, hanging from the hips. */
function skirt(color, r0, r1, len, open = 0.5, trim) {
  const g = new THREE.CylinderGeometry(r0, r1, len, 26, 5, true, open / 2, PI * 2 - open), inner = g.clone(); inner.scale(0.965, 1, 0.965); const i = inner.toNonIndexed(), a = i.attributes.position.array, n = i.attributes.normal.array;
  for (let k = 0; k < a.length; k += 9) for (let q = 0; q < 3; q++) for (const arr of [a, n]) { const t = arr[k + q]; arr[k + q] = arr[k + 3 + q]; arr[k + 3 + q] = t; }
  for (let k = 0; k < n.length; k++) n[k] = -n[k];
  return [part(color, g, { p: [0, -len / 2, 0], s: [1.05, 1, 0.9] }), part(new THREE.Color(color).multiplyScalar(0.55), i, { p: [0, -len / 2, 0], s: [1.05, 1, 0.9] }), trim && part(trim, new THREE.TorusGeometry(r1, 0.009, 6, 40, PI * 2 - open), { r: [PI / 2, 0, PI / 2 + open / 2], p: [0, -len, 0], s: [0.9, 1.05, 1] })];
}

const DESIGNS = {
  wick() {
    const C = { skin: '#8a553b', top: '#e0a02e', sleeve: '#e0a02e', pants: '#2b3350', boots: '#5a3322', glove: '#3a2620' }, b = body(C, 1, 0.8), brass = '#d9a441', dark = '#b87a1c';
    // Oilskin rain coat with a storm collar and a short shoulder cape.
    add(b, 'hips', skirt('#e0a02e', 0.15, 0.27, 0.42, 0.9, dark), part('#4a2c1e', cyl(0.147, 0.15, 0.045, 24), { s: [1.05, 1, 0.84], p: [0, 0.045, 0] }), part(brass, box(0.055, 0.05, 0.018, 0.008), { p: [0, 0.045, 0.13] }));
    add(b, 'chest', part(dark, lathe([[0.235, 0.05], [0.222, 0.1], [0.175, 0.2], [0.09, 0.27]], 24), { s: [1.06, 1, 0.84] }), part('#e0a02e', lathe([[0.072, 0.24], [0.098, 0.3], [0.112, 0.345], [0.1, 0.345], [0.07, 0.27]], 20), { s: [1, 1, 0.95], p: [0, 0, -0.008] }), [0.13, 0.03].map(y => part(brass, ball(0.013), { p: [0.03, y, 0.13 - (0.13 - y) * 0.06] })));
    for (const s of ['R', 'L']) add(b, `el${s}`, part(dark, lathe([[0.056, -0.2], [0.066, -0.17], [0.058, -0.13]], 16)));
    for (const s of ['R', 'L']) add(b, `kn${s}`, part(C.boots, lathe([[0.088, -0.15], [0.098, -0.1], [0.07, -0.08]], 16)));
    // Curly bob, ember-tipped, under a lamplighter's cap with goggles.
    const curls = [];
    for (let i = 0; i < 26; i++) { const a = -0.2 + (i / 25) * (PI + 0.4), row = i % 3, r = 0.118 + (i % 2) * 0.012; curls.push(part(row === 2 ? '#d8652a' : '#241519', ball(0.034 - row * 0.002, 10, 8), { p: [Math.cos(a) * r, 0.03 - row * 0.05, -Math.sin(a) * r * 0.95 + 0.01] })); }
    for (const x of [-0.085, -0.05, 0.05, 0.088]) curls.push(part('#241519', ball(0.027, 10, 8), { p: [x, 0.076 - Math.abs(x) * 0.2, 0.093 - Math.abs(x) * 0.25] }));
    add(b, 'head', cap('#241519', 1.05), curls, part('#2b3350', lathe([[0.136, 0.0], [0.142, 0.02], [0.15, 0.055], [0.12, 0.095], [0.0, 0.105]], 26), { p: [0, 0.07, -0.012], r: [-0.12, 0, 0] }), part('#1d2338', new THREE.SphereGeometry(0.15, 20, 6, 0.35, PI - 0.7, PI / 2 - 0.12, 0.24), { p: [0, 0.088, 0.03], s: [0.95, 0.3, 0.95], r: [0.2, 0, 0] }),
      part('#4a2c1e', ring(0.141, 0.011, 30), { r: [PI / 2 - 0.14, 0, 0], p: [0, 0.1, -0.01] }), [-1, 1].map(m => [part(brass, ring(0.031, 0.009, 18), { p: [m * 0.041, 0.118, 0.122], r: [-0.25, m * 0.25, 0] }), part('#ffcf7a', ball(0.027, 12, 8), { p: [m * 0.041, 0.118, 0.118], s: [1, 1, 0.45], r: [-0.25, m * 0.25, 0], glow: 0.35 })]));
    // Lamp pole: a long shaft, a shepherd's hook, and a lit glass lantern.
    const w = [part('#5b3a26', cyl(0.017, 0.02, 1.75, 10), { p: [0, 0.18, 0] }), [-0.66, -0.12, 0.5].map(y => part(brass, cyl(0.026, 0.026, 0.05, 12), { p: [0, y, 0] })), part(brass, lathe([[0.001, -0.06], [0.03, 0], [0.02, 0.05]], 12), { p: [0, -0.74, 0] }),
      part('#2f2b33', lock([[0, 1.03, 0], [0, 1.24, 0], [0, 1.37, 0.09], [0, 1.33, 0.21], [0, 1.25, 0.22]], u => 0.018 - u * 0.006, 1, 18)),
      part(brass, cyl(0.02, 0.085, 0.06, 6), { p: [0, 1.2, 0.22] }), part(brass, cyl(0.075, 0.06, 0.03, 6), { p: [0, 0.965, 0.22] }), part('#ffb648', cyl(0.062, 0.055, 0.19, 6), { p: [0, 1.075, 0.22], glow: 0.9 }), [0, 1, 2, 3, 4, 5].map(i => part('#2f2b33', cyl(0.006, 0.006, 0.2, 6), { p: [Math.sin(i * PI / 3 + PI / 6) * 0.068, 1.075, 0.22 + Math.cos(i * PI / 3 + PI / 6) * 0.068] })), part('#2f2b33', ring(0.016, 0.005, 12), { p: [0, 1.245, 0.22] })];
    return { parts: b, weapon: w, tip: 1.3, base: 0.55, twoHand: 0.42, face: { iris: ['#8a3d12', '#ffb03a'], brow: '#241519', smile: 13, eyeH: 46, line: 'rgba(60,25,20,.8)', paint: g => { g.fillStyle = 'rgba(210,90,60,.25)'; for (const x of [130, 382]) { g.beginPath(); g.ellipse(x, 330, 34, 16, 0, 0, 7); g.fill(); } } }, rim: '#ffc48a', light: ['#ffa040', [0, 1.075, 0.22]],
      cloth: [{ bone: 'chest', top: side(4, u => [-0.05 + u * 0.1, 0.27, -0.12]), rows: 8, len: 0.85, color: '#c23b2a', tip: '#ff8a3a', flare: 0.5, wind: 1.4 }] };
  },
  hour() {
    const C = { skin: '#e8c3a4', top: '#24386b', sleeve: '#24386b', pants: '#d9d4c8', boots: '#1b1e2c', glove: '#f0ece2' }, b = body(C, 0.95), gold = '#d8b45a', navy = '#1a2850';
    // Tailcoat over a white waistcoat, with a clock-gear shoulder.
    add(b, 'chest', part('#efe9dc', plate([[-0.055, -0.06], [0.055, -0.06], [0.078, 0.2], [-0.078, 0.2]], 0.01, 0.006), { p: [0, 0, 0.122], r: [-0.06, 0, 0] }), part('#ffffff', lock([[0, 0.255, 0.06], [0.012, 0.215, 0.13], [-0.01, 0.15, 0.152], [0.01, 0.09, 0.15]], u => 0.03 + 0.02 * Math.sin(u * PI), 0.4)), part(navy, lathe([[0.06, 0.25], [0.085, 0.32], [0.078, 0.325], [0.052, 0.27]], 20)), [-1, 1].map(m => part(navy, plate([[0, 0], [0.055, 0.06], [0.05, 0.2], [0.012, 0.22]], 0.012, 0.005), { p: [m * 0.062, 0.0, 0.128], r: [-0.08, m * 0.35, 0], s: [m, 1, 1] })));
    const gear = (r, n, c) => [part(c, cyl(r, r, 0.022, 26)), Array.from({ length: n }, (_, i) => part(c, box(0.024, 0.022, 0.028, 0.004), { p: [Math.sin(i / n * PI * 2) * (r + 0.009), 0, Math.cos(i / n * PI * 2) * (r + 0.009)], r: [0, i / n * PI * 2, 0] })), part(navy, cyl(r * 0.62, r * 0.62, 0.026, 22)), part('#9ad0ff', cyl(r * 0.2, r * 0.2, 0.034, 14), { glow: 0.7 }), part('#f4e6b8', box(0.008, 0.03, r * 1.05, 0.003), { p: [0, 0.002, r * 0.22] }), part('#f4e6b8', box(0.008, 0.03, r * 0.7, 0.003), { p: [r * 0.15, 0.002, 0], r: [0, PI / 2, 0] })];
    const pad = gear(0.082, 14, gold); add(b, 'shL', pad.flat(Infinity).map(g => g.applyMatrix4(new THREE.Matrix4().makeRotationZ(-0.95).setPosition(0.045, 0.045, 0))));
    for (const s of ['R', 'L']) { add(b, `el${s}`, part(gold, lathe([[0.046, -0.22], [0.056, -0.19], [0.056, -0.16], [0.05, -0.15]], 16))); add(b, `kn${s}`, part(gold, ring(0.086, 0.007, 20), { r: [PI / 2, 0, 0], p: [0, -0.132, 0] })); }
    add(b, 'hips', part(navy, cyl(0.137, 0.142, 0.05, 24), { s: [1.05, 1, 0.84], p: [0, 0.045, 0] }), part(gold, cyl(0.032, 0.032, 0.016, 18), { r: [PI / 2, 0, 0], p: [0, 0.045, 0.122] }));
    // Ash-grey hair swept to one side, tied low.
    const H = '#8f98a8', D = '#6f7889', hair = [cap(H, 1.075, 0.6)];
    for (const [x0, x1, y1, z1, r] of [[-0.02, -0.105, 0.03, 0.115, 0.03], [0.0, -0.12, -0.01, 0.085, 0.03], [0.02, -0.07, 0.055, 0.135, 0.028], [0.045, 0.1, 0.045, 0.112, 0.026], [0.06, 0.128, 0.0, 0.07, 0.026]]) hair.push(part(x1 < -0.1 ? D : H, lock([[x0, 0.135, 0.03], [(x0 + x1) / 2, 0.142, 0.1], [x1 * 0.95, 0.09, z1 + 0.01], [x1, y1, z1]], r, 0.45)));
    for (let i = 0; i < 7; i++) { const a = PI * (0.08 + i / 7 * 0.98); hair.push(part(i % 2 ? H : D, lock([[Math.cos(a) * 0.09, 0.09, -Math.sin(a) * 0.09], [Math.cos(a) * 0.128, 0.0, -Math.sin(a) * 0.125], [Math.cos(a) * 0.1, -0.1, -Math.sin(a) * 0.105]], 0.034, 0.5))); }
    add(b, 'head', hair, part(gold, ring(0.022, 0.006, 14), { p: [0, -0.075, -0.115] }), part(H, lock([[0, -0.07, -0.11], [0, -0.13, -0.155], [0.01, -0.22, -0.15], [0.02, -0.31, -0.12]], 0.028, 0.7)));
    // Rapier: a tower clock's minute hand with the dial as its guard.
    const dial = [part(gold, ring(0.072, 0.009, 28), { r: [PI / 2, 0, 0], p: [0, 0.075, 0] }), part('#f3efe2', cyl(0.07, 0.07, 0.008, 28), { p: [0, 0.075, 0] }), Array.from({ length: 12 }, (_, i) => part('#1a2850', box(0.005, 0.012, i % 3 ? 0.012 : 0.02, 0.001), { p: [Math.sin(i * PI / 6) * 0.056, 0.076, Math.cos(i * PI / 6) * 0.056], r: [0, i * PI / 6, 0] }))];
    const w = [part('#1b1e2c', cyl(0.014, 0.016, 0.16, 10), { p: [0, -0.01, 0] }), part(gold, ball(0.022), { p: [0, -0.1, 0] }), dial, part('#cfe6ff', plate([[-0.016, 0.08], [0.016, 0.08], [0.011, 0.74], [0.034, 0.8], [0.03, 0.86], [0, 1.16], [-0.03, 0.86], [-0.034, 0.8], [-0.011, 0.74]], 0.006, 0.004)), part('#8cc8ff', box(0.006, 0.62, 0.016, 0.002), { p: [0, 0.42, 0], glow: 0.55 }), part('#8cc8ff', cyl(0.011, 0.011, 0.02, 12), { r: [PI / 2, 0, 0], p: [0, 0.82, 0], glow: 0.9 })];
    return { parts: b, weapon: w, tip: 1.16, base: 0.3, face: { iris: ['#2a4c8f', '#8fd0ff'], brow: '#6f7889', smile: 2, eyeH: 34, eyeW: 48, tilt: 2, stern: 13 }, rim: '#a9ccff', cloth: [{ bone: 'hips', top: side(3, u => [-0.12 + u * 0.1, 0.03, -0.125]), rows: 7, len: 0.66, color: '#24386b', tip: '#1a2850', flare: 0.4, wind: 0.6, stiff: 0.05 }, { bone: 'hips', top: side(3, u => [0.02 + u * 0.1, 0.03, -0.125]), rows: 7, len: 0.66, color: '#24386b', tip: '#1a2850', flare: 0.4, wind: 0.6, stiff: 0.05 }] };
  },
  kite() {
    const C = { skin: '#c98d62', top: '#f3ead6', sleeve: '#c98d62', fore: '#1f7d72', pants: '#1c5f63', boots: '#8a5a34', glove: '#c98d62' }, b = body(C, 0.92, 0.9), teal = '#27a08c', coral = '#ff7a5a';
    // Cropped sailcloth jacket, sash, wrapped forearms.
    add(b, 'chest', part('#f3ead6', lathe([[0.158, -0.03], [0.17, 0.02], [0.182, 0.13], [0.152, 0.23], [0.085, 0.28]], 22), { s: [1.13, 1, 0.79] }), part(coral, lathe([[0.06, 0.245], [0.09, 0.262], [0.098, 0.29], [0.075, 0.312], [0.05, 0.3]], 20)), part(teal, plate([[0, 0], [0.06, 0.03], [0.02, 0.15]], 0.008, 0.004), { p: [0.03, 0.03, 0.14], r: [-0.1, 0.2, 0] }), part(coral, plate([[0, 0], [-0.06, 0.03], [-0.02, 0.15]], 0.008, 0.004), { p: [0.022, 0.03, 0.142], r: [-0.1, 0.05, 0] }));
    for (const s of ['R', 'L']) { add(b, `sh${s}`, part('#f3ead6', lathe([[0.078, -0.1], [0.088, -0.05], [0.074, 0.03], [0.02, 0.06]], 16))); add(b, `el${s}`, [0.04, 0.1, 0.16].map(y => part('#165a54', ring(0.05 - y * 0.05, 0.006, 18), { r: [PI / 2 + 0.2, 0, 0], p: [0, -y, 0] }))); add(b, `kn${s}`, part('#f3ead6', lathe([[0.084, -0.15], [0.092, -0.125], [0.066, -0.1]], 16))); }
    add(b, 'hips', part(coral, lathe([[0.142, -0.02], [0.15, 0.03], [0.14, 0.085]], 22), { s: [1.06, 1, 0.84] }), part(coral, ball(0.034), { p: [-0.13, 0.03, 0.06] }), skirt(teal, 0.145, 0.2, 0.17, 2.2));
    // Dark green hair, feathered fringe and one long braid.
    const H = '#1e4a3c', L = '#2f6d56', hair = [cap(H, 1.07, 0.6)];
    for (const [x, y, z, r] of [[-0.095, 0.0, 0.092, 0.027], [-0.05, 0.045, 0.128, 0.027], [0.0, 0.058, 0.137, 0.024], [0.055, 0.04, 0.126, 0.028], [0.1, -0.005, 0.09, 0.027]]) hair.push(part(Math.abs(x) > 0.06 ? L : H, lock([[x * 0.3, 0.138, 0.03], [x * 0.75, 0.13, 0.1], [x, y, z]], r, 0.45)));
    for (const m of [-1, 1]) hair.push(part(L, lock([[m * 0.1, 0.06, 0.03], [m * 0.13, -0.02, 0.045], [m * 0.118, -0.13, 0.05], [m * 0.128, -0.19, 0.06]], 0.022, 0.5)));
    for (let i = 0; i < 6; i++) { const a = PI * (0.1 + i / 6 * 0.95); hair.push(part(H, lock([[Math.cos(a) * 0.09, 0.08, -Math.sin(a) * 0.09], [Math.cos(a) * 0.125, 0, -Math.sin(a) * 0.12], [Math.cos(a) * 0.07, -0.09, -Math.sin(a) * 0.11]], 0.034, 0.5))); }
    for (let i = 0; i < 9; i++) hair.push(part(i % 2 ? L : H, ball(0.034 - i * 0.0016, 10, 8), { p: [(i % 2 ? 1 : -1) * 0.007, -0.07 - i * 0.048, -0.135 - Math.sin(i * 0.4) * 0.03], s: [1.05, 0.9, 0.85] }));
    hair.push(part(coral, cyl(0.02, 0.024, 0.03, 12), { p: [0, -0.51, -0.13] }), part(L, lock([[0, -0.52, -0.13], [0, -0.58, -0.12], [0, -0.63, -0.13]], 0.022, 0.8)), part(coral, plate([[0, 0], [0.05, 0.04], [0, 0.1], [-0.05, 0.04]], 0.006, 0.003), { p: [0.118, 0.05, 0.0], r: [0, PI / 2, 0.3] }));
    add(b, 'head', hair);
    // Sail-knives: a curved blade with a little sail stretched behind it.
    const w = [part('#8a5a34', cyl(0.015, 0.016, 0.15, 10)), part(coral, ring(0.024, 0.007, 14), { p: [0, -0.095, 0] }), part('#dffcf2', plate([[-0.012, 0.07], [0.024, 0.08], [0.052, 0.26], [0.036, 0.46], [-0.04, 0.66], [-0.002, 0.42], [0.006, 0.24]], 0.006, 0.004), { r: [0, PI / 2, 0] }), part(teal, plate([[-0.005, 0.1], [0.002, 0.24], [-0.012, 0.44], [-0.15, 0.2]], 0.003, 0), { r: [0, PI / 2, 0] }), part('#8effdc', plate([[0.05, 0.26], [0.058, 0.27], [0.04, 0.47], [-0.036, 0.655], [0.032, 0.46]], 0.009, 0), { r: [0, PI / 2, 0], glow: 0.7 })];
    return { parts: b, weapon: w, weaponL: true, tip: 0.66, base: 0.12, face: { iris: ['#1a7a5c', '#9af2c8'], brow: '#1e4a3c', smile: 11, eyeH: 44, tilt: -7, stern: 4 }, rim: '#a8ffe4', cloth: [{ bone: 'hips', top: [[-0.14, 0.03, 0.03], [-0.13, 0.03, -0.02]], rows: 9, len: 0.8, color: coral, tip: '#ffd28a', flare: 0.8, wind: 1.6 }, { bone: 'chest', top: [[-0.03, 0.27, -0.1], [0.01, 0.27, -0.105]], rows: 10, len: 1.05, color: coral, tip: '#ffe2a8', flare: 0.9, wind: 1.9 }, { bone: 'chest', top: [[0.02, 0.27, -0.105], [0.055, 0.27, -0.1]], rows: 10, len: 0.92, color: teal, tip: '#c8fff0', flare: 0.9, wind: 1.7 }] };
  },
  bell() {
    const C = { skin: '#b9795a', top: '#5b4a42', sleeve: '#b9795a', pants: '#3a3440', boots: '#2a2226', glove: '#6b4630' }, b = body(C, 1.42), bronze = '#c58a3c', dk = '#8a5a26', hide = '#7a4a2c';
    // Leather apron, rope belt, a small bell on each shoulder.
    add(b, 'chest', part(hide, plate([[-0.12, -0.08], [0.12, -0.08], [0.1, 0.17], [-0.1, 0.17]], 0.02, 0.01), { p: [0, 0, 0.168], r: [-0.1, 0, 0] }), [-1, 1].map(m => part(hide, lock([[m * 0.09, 0.16, 0.165], [m * 0.13, 0.27, 0.06], [m * 0.11, 0.25, -0.1], [m * 0.02, 0.1, -0.175]], () => 0.022, 0.4))));
    add(b, 'hips', skirt(hide, 0.19, 0.25, 0.4, 3.5).map((g, i) => g && i < 2 ? g.applyMatrix4(new THREE.Matrix4().makeRotationY(PI)) : null), part('#d8c49a', ring(0.186, 0.02, 30), { r: [PI / 2, 0, 0], p: [0, 0.05, 0], s: [1.05, 0.86, 1] }), part('#d8c49a', ball(0.04), { p: [0.1, 0.05, 0.15] }), part('#d8c49a', limb(0.018, 0.024, 0.16), { p: [0.1, 0.03, 0.165], r: [0.1, 0, 0.12] }));
    const bellPad = m => [part(bronze, lathe([[0.158, -0.1], [0.146, -0.075], [0.112, -0.02], [0.1, 0.05], [0.07, 0.092], [0.001, 0.1]], 26), { p: [m * 0.03, 0.02, 0], r: [0, 0, m * 0.45] }), part(dk, ring(0.112, 0.008, 28), { p: [m * 0.022, 0.0, 0], r: [PI / 2, m * 0.45, 0] }), part(dk, ring(0.026, 0.009, 14), { p: [m * -0.018, 0.135, 0], r: [0, 0, 0] })];
    add(b, 'shL', bellPad(1)); add(b, 'shR', bellPad(-1));
    for (const s of ['R', 'L']) { add(b, `el${s}`, part(hide, lathe([[0.062, -0.23], [0.078, -0.19], [0.084, -0.08], [0.078, -0.05]], 18)), [0.09, 0.17].map(y => part(bronze, ring(0.084 - (y - 0.09) * 0.04, 0.007, 20), { r: [PI / 2, 0, 0], p: [0, -y, 0] }))); add(b, `kn${s}`, part(bronze, ball(0.085), { p: [0, 0.0, 0.052], s: [1.05, 1.15, 0.72] })); }
    // Bald, with a braided copper beard and heavy brows.
    const B = '#c4582c', L = '#e27a3f', beard = [part(B, shapeHead(new THREE.SphereGeometry(HEAD, 24, 12, 0.1, PI - 0.2, PI * 0.62, PI * 0.38)), { s: [1.1, 1.08, 1.1], p: [0, 0.0, 0.006] })];
    for (const [x, len, r] of [[-0.075, 0.13, 0.04], [-0.04, 0.2, 0.044], [0, 0.26, 0.05], [0.04, 0.2, 0.044], [0.075, 0.13, 0.04]]) beard.push(part(Math.abs(x) === 0.04 ? L : B, lock([[x * 0.9, -0.075, 0.095], [x * 1.15, -0.075 - len * 0.5, 0.135], [x * 0.7, -0.08 - len, 0.12]], r, 0.65)));
    for (const m of [-1, 1]) beard.push(part(L, lock([[0, -0.052, 0.135], [m * 0.045, -0.058, 0.138], [m * 0.09, -0.1, 0.112]], 0.02, 0.6)), part(B, lock([[m * 0.02, 0.05, 0.13], [m * 0.055, 0.065, 0.122], [m * 0.095, 0.045, 0.092]], 0.013, 0.8)), part(B, lock([[m * 0.112, 0.03, 0.02], [m * 0.122, -0.03, 0.025], [m * 0.1, -0.09, 0.05]], 0.022, 0.6)));
    beard.push(part(bronze, cyl(0.028, 0.032, 0.035, 14), { p: [0, -0.25, 0.128] }), part(bronze, ring(0.02, 0.005, 14), { p: [-0.122, -0.04, 0], r: [0, PI / 2, 0] }));
    add(b, 'head', beard);
    // Maul: a cast bell on a beam.
    const m4 = new THREE.Matrix4().makeRotationX(PI / 2).setPosition(0, 0.98, -0.02), head = [part(bronze, lathe([[0.001, -0.17], [0.2, -0.17], [0.215, -0.19], [0.225, -0.18], [0.2, -0.13], [0.155, -0.03], [0.14, 0.09], [0.11, 0.17], [0.05, 0.195], [0.001, 0.2]], 30)), [-0.1, 0.06].map(y => part(dk, ring(y < 0 ? 0.186 : 0.146, 0.01, 32), { r: [PI / 2, 0, 0], p: [0, y, 0] })), part('#ffd98a', ring(0.17, 0.007, 32), { r: [PI / 2, 0, 0], p: [0, -0.06, 0], glow: 0.7 }), part('#2f2b33', ball(0.055), { p: [0, -0.2, 0] }), part(dk, cyl(0.05, 0.07, 0.07, 16), { p: [0, 0.22, 0] })].flat(Infinity).map(g => g.applyMatrix4(m4));
    const w = [part('#4a3022', cyl(0.026, 0.03, 1.5, 12), { p: [0, 0.18, 0] }), part('#d8c49a', cyl(0.034, 0.034, 0.24, 12), { p: [0, 0, 0] }), part('#d8c49a', cyl(0.034, 0.034, 0.2, 12), { p: [0, -0.4, 0] }), part(bronze, ball(0.045), { p: [0, -0.58, 0] }), head, part('#2f2b33', box(0.1, 0.16, 0.1, 0.02), { p: [0, 0.98, -0.02] })];
    return { parts: b, weapon: w, tip: 1.18, base: 0.72, twoHand: 0.4, scale: 1.1, dims: { ...BASE, sh: 0.265, hip: 0.115 }, face: { iris: ['#5a3a1a', '#d8a050'], brow: 'rgba(0,0,0,0)', smile: 0, eyeH: 26, eyeW: 40, tilt: 3, lashW: 7, paint: g => { g.strokeStyle = 'rgba(120,60,45,.5)'; g.lineWidth = 5; g.beginPath(); g.moveTo(352, 170); g.lineTo(392, 320); g.stroke(); } }, rim: '#ffd9a0', cloth: [] };
  },
  moth() {
    const C = { skin: '#d8c4d0', top: '#3b2a4f', sleeve: '#3b2a4f', pants: '#2a2038', boots: '#6d5a86', glove: '#2a2038' }, b = body(C, 0.9, 0.7), pale = '#e9ddf2', vio = '#8a5fc0', dust = '#c9a86a';
    // High-collared dress with a layered hem and a furry moth ruff.
    add(b, 'hips', skirt('#4a3564', 0.14, 0.25, 0.34, 0.5, dust), skirt('#3b2a4f', 0.145, 0.21, 0.2, 0.3, pale), part(dust, cyl(0.135, 0.138, 0.03, 24), { s: [1.05, 1, 0.84], p: [0, 0.045, 0] }));
    const ruff = []; for (let i = 0; i < 18; i++) { const a = i / 18 * PI * 2; ruff.push(part(i % 2 ? pale : '#cbb8dc', lock([[Math.cos(a) * 0.06, 0.29, Math.sin(a) * 0.055], [Math.cos(a) * 0.14, 0.275, Math.sin(a) * 0.115], [Math.cos(a) * 0.19, 0.2, Math.sin(a) * 0.15]], 0.036, 0.7, 6, 7))); }
    add(b, 'chest', ruff, part('#c8a0ff', ball(0.026), { p: [0, 0.18, 0.165], s: [1, 1.3, 0.6], glow: 0.8 }));
    for (const s of ['R', 'L']) { add(b, `el${s}`, part('#4a3564', lathe([[0.085, -0.23], [0.08, -0.2], [0.05, -0.06]], 18)), part(dust, ring(0.085, 0.006, 22), { r: [PI / 2, 0, 0], p: [0, -0.23, 0] })); add(b, `kn${s}`, part(C.boots, lathe([[0.056, -0.4], [0.074, -0.2], [0.082, -0.06], [0.06, -0.045]], 16))); }
    // White bob under a wide, drooping hat with feathered antennae and two eyespots.
    const H = '#f2eef8', S = '#cfc6e0', hair = [cap(H, 1.06, 0.6)];
    for (let i = 0; i < 13; i++) { const a = -0.32 + i / 12 * (PI + 0.64); hair.push(part(i % 2 ? H : S, lock([[Math.cos(a) * 0.09, 0.07, -Math.sin(a) * 0.09], [Math.cos(a) * 0.132, -0.02, -Math.sin(a) * 0.125], [Math.cos(a) * 0.138, -0.09, -Math.sin(a) * 0.13], [Math.cos(a) * 0.1, -0.145, -Math.sin(a) * 0.095]], u => 0.034 * (1 - u ** 3) + 0.003, 0.5))); }
    for (const x of [-0.08, -0.045, -0.01, 0.028, 0.066]) hair.push(part(x === -0.01 ? S : H, lock([[x * 0.6, 0.12, 0.06], [x, 0.1, 0.12], [x * 1.1, 0.03, 0.134]], u => 0.024 * (1 - u ** 4) + 0.002, 0.45)));
    const hat = [part('#3b2a4f', lathe([[0.33, -0.05], [0.335, -0.042], [0.25, 0.0], [0.15, 0.03], [0.135, 0.09], [0.1, 0.17], [0.04, 0.215], [0.001, 0.22]], 34)), part('#241a33', lathe([[0.001, 0.02], [0.14, 0.018], [0.25, -0.012], [0.33, -0.054]], 34)), part(dust, ring(0.142, 0.013, 32), { r: [PI / 2, 0, 0], p: [0, 0.045, 0] })];
    for (const m of [-1, 1]) { hat.push(part(vio, ball(0.052), { p: [m * 0.2, 0.022, 0.13], s: [1, 0.18, 1], r: [0.18, 0, m * -0.2] }), part('#ffd98a', ball(0.027), { p: [m * 0.2, 0.031, 0.132], s: [1, 0.2, 1], r: [0.18, 0, m * -0.2], glow: 0.7 }), part(dust, lock([[m * 0.05, 0.16, 0.07], [m * 0.1, 0.3, 0.12], [m * 0.2, 0.4, 0.13], [m * 0.3, 0.42, 0.1]], 0.009, 1))); for (let i = 0; i < 9; i++) { const u = i / 9, x = m * (0.1 + u * 0.19), y = 0.3 + Math.sin(u * 1.5) * 0.12, l = 0.05 * (1 - u * 0.5); hat.push(part(pale, lock([[x, y, 0.12], [x + m * 0.01, y - l, 0.125 + l * 0.3]], 0.006, 1, 4, 5))); } }
    add(b, 'head', hair, hat.flat(Infinity).map(g => g.applyMatrix4(new THREE.Matrix4().makeRotationX(-0.13).setPosition(0, 0.082, -0.012))));
    // Scythe with a blade cut like a wing: the outer edge is one long arc, the inner edge is scalloped.
    const outer = side(15, u => [-0.05 + 0.93 * u, 1.0 + 0.2 * Math.sin((u * 0.82 + 0.1) * PI) - 0.42 * u * u]), wing = edge => { const inner = outer.map(([x, y], i) => { const u = i / 14, w = edge ? 0.024 * Math.sin(u * PI) + 0.002 : 0.15 * (1 - u) ** 0.7 + 0.02 * Math.abs(Math.sin(u * PI * 3.5)) * (1 - u); return [x - w * 0.12, y - w]; }); return [...outer, ...inner.reverse().slice(1)]; };
    const w = [part('#51405f', lock([[0, -0.78, 0.03], [0, -0.3, -0.02], [0, 0.3, 0.02], [0, 1.0, -0.02]], () => 0.018, 1, 20)), [-0.4, 0, 0.55].map(y => part(dust, cyl(0.026, 0.026, 0.04, 12), { p: [0, y, 0] })), part(dust, ball(0.036), { p: [0, 1.0, -0.01] }),
      part('#e7dcf5', plate(wing(0), 0.008, 0.006), { r: [0, -PI / 2, 0] }), part('#b98cff', plate(wing(1), 0.016, 0), { r: [0, -PI / 2, 0], glow: 0.85 }), part('#b98cff', cyl(0.035, 0.035, 0.022, 16), { r: [0, 0, PI / 2], p: [0, 1.08, 0.2], glow: 0.7 })];
    const eyes = (c, u, v) => { const d = Math.hypot((u - 0.55) * 1.5, (Math.abs(v - 0.5) - 0.24) * 2.4); if (d < 0.1) c.set('#ffd98a'); else if (d < 0.2) c.set('#241a33'); else if (d < 0.28) c.set(dust); if (u > 0.92) c.set(dust); };
    return { parts: b, weapon: w, tip: 0.98, tipZ: 0.7, base: 0.75, twoHand: 0.4, scale: 0.96, face: { iris: ['#5a2f8f', '#e0a8ff'], brow: '#b9aecb', smile: 5, eyeH: 48, tilt: 6, lash: '#2a1838', stern: -3, line: 'rgba(110,60,100,.75)' }, rim: '#d9b8ff', cloth: [{ bone: 'chest', top: side(15, u => { const a = PI * (1.06 + u * 0.88); return [Math.cos(a) * 0.175, 0.2, Math.sin(a) * 0.135]; }), rows: 16, len: 0.98, color: '#4a3564', tip: vio, flare: 1.9, wind: 0.8, stiff: 0.02, paint: eyes }] };
  },
};

export function buildFighter(id) {
  const d = DESIGNS[id](), bones = skeleton(d.dims), skin = toonMaterial({ rim: d.rim }), line = outlineMaterial(), materials = [skin, line];
  for (const [name, parts] of Object.entries(d.parts)) bones[name].add(meshOf(parts, skin, line));
  const face = toonMaterial({ rim: d.rim, map: faceTexture(d.face), transparent: true }), fg = shapeHead(new THREE.SphereGeometry(HEAD, 28, 22, PI / 2 - 1.02, 2.04, PI / 2 - 0.86, 1.72)); face.depthWrite = false; face.polygonOffset = true; face.polygonOffsetFactor = -2; materials.push(face);
  const f = new THREE.Mesh(fg, face); f.scale.setScalar(1.006); bones.head.add(f);
  const arm = hand => { const g = new THREE.Group(); g.position.set(0, -0.055, 0.01); g.rotation.x = Math.PI / 2; g.add(meshOf(d.weapon, skin, line)); hand.add(g); return g; };
  const weapon = arm(bones.haR), weaponL = d.weaponL ? arm(bones.haL) : null;
  const cloths = d.cloth.map(c => new Cloth({ ...c, anchor: bones[c.bone], rim: d.rim })); for (const c of cloths) materials.push(c.material);
  bones.root.scale.setScalar(d.scale ?? 1);
  return { id, root: bones.root, bones, weapon, weaponL, cloths, materials, tip: [0, d.tip, d.tipZ ?? 0], base: [0, d.base, 0], twoHand: d.twoHand ?? null, scale: d.scale ?? 1, dims: d.dims ?? BASE, light: d.light };
}
