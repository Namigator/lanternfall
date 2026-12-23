// Parts every fighter is dressed from. Interface: body(colours, width, chest) -> parts per bone · add(parts, bone, ...more) · cap (hair) · skirt · side · shapeHead · HEAD.
import * as THREE from 'three';
import { part, lathe, limb, ball, box, cyl } from './build.js';

const PI = Math.PI;
export const HEAD = 0.128;
export const side = (n, f) => Array.from({ length: n }, (_, i) => f(i / (n - 1), i));

export function shapeHead(g) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i) / HEAD, y = p.getY(i) / HEAD, z = p.getZ(i) / HEAD; const t = Math.max(0, -y);
    x *= 0.9 * (1 - 0.4 * t ** 1.7); z *= z > 0 ? 0.95 * (1 - 0.1 * t) : 1 - 0.34 * t; y *= 1.1; z += 0.1 * t * t;
    p.setXYZ(i, x * HEAD, y * HEAD, z * HEAD);
  }
  g.computeVertexNormals(); return g;
}

/** The body under the costume. `c`: skin, top, pants, boots, glove colours; `w`: shoulder and limb width. */
export function body(c, w = 1, chest = 0) {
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
export const add = (b, bone, ...parts) => b[bone].push(...parts.flat(Infinity));
/** Skull cap of hair: the head shape a little larger, without the face. */
export const cap = (color, k = 1.07, low = 0.62) => part(color, shapeHead(new THREE.SphereGeometry(HEAD, 28, 20, PI, PI * 2, 0, PI * low)), { s: [k * 1.02, k, k], p: [0, 0.006, -0.012] });
/** Coat skirt: open at the front, flared, hanging from the hips. */
export function skirt(color, r0, r1, len, open = 0.5, trim) {
  const g = new THREE.CylinderGeometry(r0, r1, len, 26, 5, true, open / 2, PI * 2 - open), inner = g.clone(); inner.scale(0.965, 1, 0.965); const i = inner.toNonIndexed(), a = i.attributes.position.array, n = i.attributes.normal.array;
  for (let k = 0; k < a.length; k += 9) for (let q = 0; q < 3; q++) for (const arr of [a, n]) { const t = arr[k + q]; arr[k + q] = arr[k + 3 + q]; arr[k + 3 + q] = t; }
  for (let k = 0; k < n.length; k++) n[k] = -n[k];
  return [part(color, g, { p: [0, -len / 2, 0], s: [1.05, 1, 0.9] }), part(new THREE.Color(color).multiplyScalar(0.55), i, { p: [0, -len / 2, 0], s: [1.05, 1, 0.9] }), trim && part(trim, new THREE.TorusGeometry(r1, 0.009, 6, 40, PI * 2 - open), { r: [PI / 2, 0, PI / 2 + open / 2], p: [0, -len, 0], s: [0.9, 1.05, 1] })];
}

