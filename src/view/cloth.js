// Verlet cloth strips for capes, coat tails, scarves and ribbons. View only: it never affects the fight.
// Interface: new Cloth({anchor, top: [[x,y,z]...], rows, len, flare, color, tip, stiff, wind}) · mesh (add to the scene) · update(dt, body, wind) · reset().
import * as THREE from 'three';
import { toonMaterial } from './build.js';

export class Cloth {
  constructor(o) {
    Object.assign(this, { rows: 7, flare: 1, stiff: 0, wind: 1, out: [0, 0, -1], ...o });
    this.cols = o.top.length; this.seg = o.len / (this.rows - 1); const n = this.cols * this.rows;
    this.p = new Float32Array(n * 3); this.q = new Float32Array(n * 3); this.live = false;
    const g = this.geometry = new THREE.BufferGeometry(), idx = [], col = new Float32Array(n * 3), a = new THREE.Color(o.color), b = new THREE.Color(o.tip ?? o.color), c = new THREE.Color();
    for (let r = 0; r < this.rows; r++) for (let k = 0; k < this.cols; k++) {
      const u = r / (this.rows - 1); c.copy(a).lerp(b, u ** 2); if (o.paint) o.paint(c, u, this.cols > 1 ? k / (this.cols - 1) : 0.5); col.set([c.r, c.g, c.b], (r * this.cols + k) * 3);
      if (r && k) { const i = r * this.cols + k; idx.push(i, i - 1, i - this.cols, i - 1, i - this.cols - 1, i - this.cols); }
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(n).fill(o.glow ?? 0), 1)); g.setIndex(idx);
    this.material = toonMaterial({ side: THREE.DoubleSide, rim: o.rim }); this.mesh = new THREE.Mesh(g, this.material); this.mesh.frustumCulled = false; this.mesh.castShadow = true;
    this.v = new THREE.Vector3(); this.w = new THREE.Vector3(); this.time = 0;
  }
  reset() { this.live = false; }
  /** `body`: {x, y, z, r, h} upright cylinder the cloth stays outside of. */
  update(dt, body, wind) {
    const { p, q, cols, rows, v, w } = this; this.time += dt;
    this.anchor.updateWorldMatrix(true, false);
    const place = (r, k, out) => { const t = this.top[k], u = r / (rows - 1), mid = (cols - 1) / 2, f = cols > 1 ? (k - mid) * this.flare * u * 0.12 : 0; out.set(t[0] + f + this.out[0] * u * 0.12, t[1] - this.seg * r, t[2] + this.out[2] * u * 0.12).applyMatrix4(this.anchor.matrixWorld); };
    if (!this.live) { for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) { place(r, k, v); const i = (r * cols + k) * 3; p[i] = q[i] = v.x; p[i + 1] = q[i + 1] = v.y; p[i + 2] = q[i + 2] = v.z; } this.live = true; }
    const steps = Math.min(3, Math.max(1, Math.round(dt * 90))), h = dt / steps;
    for (let s = 0; s < steps; s++) {
      for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
        const i = (r * cols + k) * 3;
        if (r === 0) { place(0, k, v); p[i] = v.x; p[i + 1] = v.y; p[i + 2] = v.z; continue; }
        const g = Math.sin(this.time * 2.3 + r * 0.7 + k * 0.5) * 0.9 * this.wind;
        for (let a = 0; a < 3; a++) { const d = (p[i + a] - q[i + a]) * 0.965; q[i + a] = p[i + a]; p[i + a] += d + (a === 1 ? -7.5 : a === 0 ? wind.x * this.wind + g : wind.z * this.wind + g * 0.6) * h * h; }
        if (this.stiff) { place(r, k, w); for (const [a, t] of [[0, w.x], [1, w.y], [2, w.z]]) p[i + a] += (t - p[i + a]) * this.stiff * (1 - r / rows); }
      }
      for (let it = 0; it < 3; it++) {
        for (let r = 1; r < rows; r++) for (let k = 0; k < cols; k++) {
          const i = (r * cols + k) * 3, j = i - cols * 3; this.#link(j, i, this.seg, r === 1);
          if (k) this.#link(i - 3, i, this.gap(r, k), false);
        }
      }
      for (let r = 1; r < rows; r++) for (let k = 0; k < cols; k++) {
        const i = (r * cols + k) * 3, x = p[i] - body.x, z = p[i + 2] - body.z, d = Math.hypot(x, z);
        if (d < body.r && p[i + 1] < body.y + body.h && d > 1e-4) { p[i] = body.x + x / d * body.r; p[i + 2] = body.z + z / d * body.r; }
        if (p[i + 1] < 0.02) p[i + 1] = 0.02;
      }
    }
    this.geometry.attributes.position.array.set(p); this.geometry.attributes.position.needsUpdate = true; this.geometry.computeVertexNormals();
  }
  gap(r, k) { const a = this.top[k], b = this.top[k - 1]; return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * (1 + this.flare * (r / (this.rows - 1))); }
  #link(a, b, len, fixed) {
    const p = this.p, x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], d = Math.hypot(x, y, z) || 1e-6, k = (d - len) / d, wa = fixed ? 0 : 0.5, wb = fixed ? 1 : 0.5;
    p[a] += x * k * wa; p[a + 1] += y * k * wa; p[a + 2] += z * k * wa; p[b] -= x * k * wb; p[b + 1] -= y * k * wb; p[b + 2] -= z * k * wb;
  }
}
