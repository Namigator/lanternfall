// Draws one fighter from its simulated state: samples a clip by action tick, solves arms and legs, drives cloth, blade
// trails and hit flashes. Interface: new FighterView(id, scene) · update(state, foe, dt, opts) · weaponPoint(u) · dispose().
import * as THREE from 'three';
import { buildFighter } from './characters.js';
import { CLIPS, SHARED } from './poses.js';
import { MORE_CLIPS } from './poses-more.js';
import { FIGHTERS } from '../data/fighters.js';

const V = THREE.Vector3, Q = THREE.Quaternion, DOWN = new V(0, -1, 0);
const v1 = new V(), v2 = new V(), v3 = new V(), v4 = new V(), m1 = new THREE.Matrix4(), q1 = new Q(), q2 = new Q();
const KEYS = { h: 3, hr: 3, s: 3, n: 3, R: 9, L: 9, a: 3, b: 3 };
const copy = p => { const o = { lie: p.lie ?? 0 }; for (const k in KEYS) o[k] = p[k] ? [...p[k]] : null; return o; };
const fill = (p, base) => { const o = { lie: p.lie ?? 0 }; for (const k in KEYS) o[k] = p[k] ?? base[k] ?? null; return o; };
function mix(a, b, u) {
  const o = { lie: a.lie + (b.lie - a.lie) * u };
  for (const k in KEYS) o[k] = a[k] && b[k] ? a[k].map((x, i) => x + (b[k][i] - x) * u) : (b[k] ?? a[k]);
  return o;
}
const ease = u => u * u * (3 - 2 * u);

/** Points a bone's -Y along `dir` with its +Z toward `bend` (both in the parent's space). */
function aim(bone, dir, bend) { const y = v3.copy(dir).negate().normalize(), x = v4.crossVectors(y, bend).normalize(); m1.makeBasis(x, y, new V().crossVectors(x, y)); bone.quaternion.setFromRotationMatrix(m1); }
/** Two-bone reach: `upper` bends at `lower` so the end lands on `target` (space of upper's parent); `pole` is where the joint points. */
function reach(upper, lower, la, lb, target, pole, foreBend) {
  const to = v1.copy(target).sub(upper.position), d = Math.min(Math.max(to.length(), 0.05), (la + lb) * 0.998), dir = to.normalize().clone(), cos = (la * la + d * d - lb * lb) / (2 * la * d), side = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  const elbow = dir.clone().multiplyScalar(la * cos).addScaledVector(side, la * Math.sqrt(Math.max(0, 1 - cos * cos))), rest = dir.clone().multiplyScalar(d).sub(elbow).normalize(), hinge = side.clone().multiplyScalar(foreBend);
  aim(upper, elbow.normalize(), hinge);
  const inv = upper.quaternion.clone().invert(); aim(lower, rest.applyQuaternion(inv), hinge.applyQuaternion(inv));
}

const trailShader = { vertexShader: 'attribute vec2 st; varying vec2 vS; void main(){ vS = st; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: 'varying vec2 vS; uniform vec3 uC; uniform float uA; void main(){ float e = smoothstep(0.0,0.35,vS.y) * (1.0 - smoothstep(0.93,1.0,vS.y)); float a = pow(max(vS.x, 0.0),1.7) * e * uA; float core = smoothstep(0.7,0.93,vS.y) * vS.x; gl_FragColor = vec4(mix(uC * 1.5, vec3(1.9), core * 0.75), a);\n#include <colorspace_fragment>\n}' };
class BladeTrail {
  constructor(scene, color, n = 22) {
    this.n = n; this.rows = []; const g = this.geometry = new THREE.BufferGeometry(), st = [], idx = [];
    for (let i = 0; i < n; i++) { st.push(1 - i / (n - 1), 0, 1 - i / (n - 1), 1); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); } }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('st', new THREE.Float32BufferAttribute(st, 2)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...trailShader, uniforms: { uC: { value: new THREE.Color(color) }, uA: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); this.mesh.frustumCulled = false; scene.add(this.mesh); this.a = 0;
  }
  update(base, tip, on, dt) {
    this.a += ((on ? 0.85 : 0) - this.a) * Math.min(1, dt * (on ? 40 : 12)); this.mesh.material.uniforms.uA.value = this.a; this.mesh.visible = this.a > 0.02;
    if (!this.mesh.visible) this.rows.length = 0;
    this.rows.unshift([base.clone(), tip.clone()]); if (this.rows.length > this.n) this.rows.pop();
    const p = this.geometry.attributes.position.array;
    for (let i = 0; i < this.n; i++) { const r = this.rows[Math.min(i, this.rows.length - 1)]; r[0].toArray(p, i * 6); r[1].toArray(p, i * 6 + 3); }
    this.geometry.attributes.position.needsUpdate = true;
  }
  dispose() { this.mesh.removeFromParent(); this.geometry.dispose(); this.mesh.material.dispose(); }
}

export class FighterView {
  constructor(id, scene, { trails = true } = {}) {
    this.id = id; this.scene = scene; this.model = buildFighter(id); this.clips = CLIPS[id] ?? MORE_CLIPS[id]; this.def = FIGHTERS[id]; this.root = this.model.root; scene.add(this.root);
    for (const c of this.model.cloths) scene.add(c.mesh);
    this.stance = copy(this.clips.stance); this.pose = copy(this.stance); this.yaw = 0; this.walk = 0; this.flash = 0; this.fade = 1; this.time = Math.random() * 9; this.spin = 0; this.pos = new V(); this.fresh = true;
    this.trails = trails ? Array.from({ length: Math.min(this.model.trails, this.model.weaponL ? 2 : 1) }, () => new BladeTrail(scene, this.def.color)) : [];
    if (this.model.light) { const [c, p] = this.model.light; this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: c, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 })); this.glow.position.set(...p); this.glow.scale.setScalar(0.8); this.model.weapon.add(this.glow); }
  }
  #sample(clip, t, stance) {
    const full = clip.map(([at, p]) => [at, fill(p, stance)]);
    let a = [0, stance], b = full[0];
    for (let i = 0; i < full.length; i++) { b = full[i]; if (t <= b[0]) break; a = b; }
    return b === a ? a[1] : mix(a[1], b[1], ease(Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])))));
  }
  hit(color = '#ffffff', amount = 0.85) { this.flash = amount; for (const m of this.model.materials) m.userData.u?.uFlashC?.value.set(color); }

  /** `f`: fighter state; `alpha`: fraction of a tick since it was computed; `winner`: play the victory pose. */
  update(f, dt, { alpha = 0, winner = false, still = false } = {}) {
    const S = this.stance, act = f.act, clip = this.clips[act], ticks = dt * 60; this.time += dt;
    let goal, rate = 0.3, trail = false, spin = 0;
    const speed = Math.hypot(f.mx, f.mz), move = still ? 0 : Math.min(1, speed / 0.07);
    if (winner && act === 'idle') goal = fill(this.clips.win, S), rate = 0.1;
    else if (Array.isArray(clip)) {
      goal = this.#sample(clip, f.t + alpha, S); rate = 0.62;
      const m = this.def.moves[act], hits = m.events.filter(e => e.do === 'hit' || e.do === 'shoot').map(e => e.at); if (hits.length && (act !== 'e' || m.drift)) trail = f.t > Math.min(...hits) - 6 && f.t < Math.max(...hits) + 7;
      const sp = this.clips.spin?.[act]; if (sp) { const u = Math.min(1, Math.max(0, (f.t + alpha - sp[0]) / (sp[1] - sp[0]))); spin = u * sp[2] * Math.PI * 2; }
    } else if (act === 'guard') goal = fill(this.clips.guard, S), rate = 0.45;
    else if (act === 'hurt' || act === 'dodge' || act === 'down' || act === 'ko') {
      const sh = SHARED[act === 'ko' ? 'down' : act], push = sh.push; goal = copy(fill(sh, S)); rate = act === 'hurt' ? 0.5 : 0.35;
      for (const k of ['R', 'L']) if (goal[k]) for (let i = 0; i < 3; i++) goal[k][i] += push[i];
      if (act === 'down' && f.stun < 16) { goal = copy(fill({ h: [0, -0.3, 0], s: [0.5, 0, 0] }, S)); rate = 0.16; }
    } else goal = S;
    goal = copy(goal);

    const local = v1.set(f.mx * f.fz - f.mz * f.fx, 0, f.mx * f.fx + f.mz * f.fz); // walk velocity seen from the fighter: x = own left, z = forward
    if (act === 'run' || act === 'guard' && move > 0.05 || this.def.moves[act]?.drift) {
      this.walk += dt * (6.2 + 34 * speed); const n = Math.max(speed, 1e-4), dx = local.x / n, dz = local.z / n, st = 0.36 * move;
      for (const [k, ph, s] of [['a', 0, -1], ['b', Math.PI, 1]]) { const c = Math.sin(this.walk * 1.35 + ph), lift = Math.max(0, Math.cos(this.walk * 1.35 + ph)); goal[k] = [s * 0.1 + dx * c * st, 0.07 + lift * 0.2 * move, dz * c * st + 0.02]; }
      goal.h[1] += -0.05 + Math.abs(Math.cos(this.walk * 1.35)) * 0.05; goal.s[0] += dz * 0.22 * move; goal.s[2] -= dx * 0.12 * move; goal.s[1] += Math.sin(this.walk * 1.35) * 0.12 * move; rate = 0.4;
    }
    const breathe = Math.sin(this.time * 2.1); goal.h[1] += breathe * 0.006; goal.s[0] += breathe * 0.014; if (goal.R) goal.R[1] += breathe * 0.008; if (goal.L) goal.L[1] += breathe * 0.008;
    this.pose = this.fresh ? goal : mix(this.pose, goal, 1 - Math.pow(1 - rate, ticks));

    // Rollback corrections move a fighter by a few centimetres; easing hides them, a real jump (teleport, new round) snaps.
    const tx = f.x + (still ? 0 : f.vx * alpha), tz = f.z + (still ? 0 : f.vz * alpha), far = Math.hypot(tx - this.pos.x, tz - this.pos.z) > 2.2 || this.fresh, k = far ? 1 : 1 - Math.pow(0.35, ticks);
    this.pos.set(this.pos.x + (tx - this.pos.x) * k, f.y, this.pos.z + (tz - this.pos.z) * k);
    const want = Math.atan2(f.fx, f.fz); let dy = want - this.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.yaw += dy * (far ? 1 : 1 - Math.pow(0.6, ticks));
    if (far) { for (const c of this.model.cloths) c.reset(); for (const t of this.trails) t.rows.length = 0; } // A teleport must not draw a blade trail across the ring.
    this.spin = spin; this.root.position.copy(this.pos); this.root.rotation.set(0, this.yaw + spin, 0); this.fresh = false;
    this.#apply(this.pose);

    const hide = this.def.moves[act]?.hide, hidden = hide && f.t >= hide[0] && f.t < hide[1]; this.fade += ((hidden ? 0 : 1) - this.fade) * (1 - Math.pow(0.72, ticks)); this.flash = Math.max(0, this.flash - dt * 5.5);
    const cold = f.frozen > 0 ? 0.5 : (f.chill ?? 0) * 0.07, charge = f.ward > 0 || f.edge > 0 || f.skin > 0 || f.vamp > 0;
    for (const m of this.model.materials) { const u = m.userData.u; if (!u) continue; if (u.uFade) u.uFade.value = this.fade; if (u.uFlash) u.uFlash.value = Math.max(this.flash, cold, charge ? 0.1 + 0.07 * Math.sin(this.time * 14) : 0); }
    if ((charge || cold) && this.flash < 0.2) for (const m of this.model.materials) m.userData.u?.uFlashC?.value.set(cold ? '#9fe6ff' : this.def.color);
    this.root.visible = this.fade > 0.03; for (const c of this.model.cloths) c.mesh.visible = this.root.visible; if (this.glow) this.glow.material.opacity = (0.42 + 0.08 * Math.sin(this.time * 9)) * this.fade;

    this.root.updateMatrixWorld(true);
    [this.model.weapon, this.model.weaponL].forEach((w, i) => { if (w && this.trails[i]) this.trails[i].update(w.localToWorld(v1.set(...this.model.base)).clone(), w.localToWorld(v2.set(...this.model.tip)).clone(), trail, dt); });
    const lying = this.pose.lie > 0.5, wind = { x: 0.7 - this.#vel(dt).x * 0.9, z: 0.4 - this.last.z * 0.9 };
    for (const c of this.model.cloths) c.update(Math.min(dt, 0.033), { x: this.pos.x, y: this.pos.y, z: this.pos.z, r: lying ? 0 : 0.17 * this.model.scale, h: 1.45 }, wind);
  }
  #vel(dt) { this.last ??= new V(); this.before ??= this.pos.clone(); this.last.copy(this.pos).sub(this.before).divideScalar(Math.max(dt, 1e-3)); this.before.copy(this.pos); return this.last; }

  #apply(p) {
    const { bones: b, dims } = this.model, twist = p.hr[1] + p.s[1];
    // Lying down turns the whole body back around the heels.
    b.hips.position.set(p.h[0], (dims.hips + p.h[1]) * (1 - p.lie) + 0.16 * p.lie, p.h[2] - 0.1 * p.lie); b.hips.rotation.set(p.hr[0] - p.lie * 1.5, p.hr[1], p.hr[2]);
    b.spine.rotation.set(p.s[0] * 0.5, p.s[1] * 0.45, p.s[2] * 0.5); b.chest.rotation.set(p.s[0] * 0.5, p.s[1] * 0.55, p.s[2] * 0.5);
    b.neck.rotation.set(-p.s[0] * 0.35 + p.n[0] * 0.4, -twist * 0.4, 0); b.head.rotation.set(-p.s[0] * 0.4 + p.n[0] * 0.6, -twist * 0.5 + p.n[1], p.n[2]);
    this.root.updateMatrixWorld(true);
    const lift = p.lie > 0.01 ? q2.setFromAxisAngle(v4.set(1, 0, 0), -p.lie * 1.5) : null;
    const place = t => { const o = new V(t[0], t[1], t[2]); if (lift) { o.y -= dims.hips; o.applyQuaternion(lift); o.y += 0.16; o.y = Math.max(0.06, o.y); } return o; };
    const arm = (s, at, dir, up) => {
      const target = b.chest.worldToLocal(this.root.localToWorld(at)), pole = new V(s === 'R' ? -0.75 : 0.75, -0.8, -0.35);
      reach(b[`sh${s}`], b[`el${s}`], dims.arm, dims.fore, target, pole, -1);
      b[`el${s}`].updateWorldMatrix(true, false);
      const y = dir.clone().normalize(), z = up.clone().addScaledVector(y, -up.dot(y)); if (z.lengthSq() < 1e-4) z.set(y.y, y.z, y.x).addScaledVector(y, -(y.y * y.x + y.z * y.y + y.x * y.z)); z.normalize();
      m1.makeBasis(new V().crossVectors(y, z), y, z); q1.setFromRotationMatrix(m1); // weapon frame in the fighter's space
      const world = this.root.getWorldQuaternion(new Q()).multiply(q1).multiply(new Q().setFromAxisAngle(new V(1, 0, 0), -Math.PI / 2)); b[`ha${s}`].quaternion.copy(b[`el${s}`].getWorldQuaternion(new Q()).invert().multiply(world));
    };
    const vec = (t, i) => { const o = new V(t[i], t[i + 1], t[i + 2]); return lift ? o.applyQuaternion(lift) : o; };
    // The hand's grip sits 5.5 cm past the wrist, so the wrist aims a little short of the target.
    arm('R', place(p.R), vec(p.R, 3), vec(p.R, 6));
    if (this.model.twoHand) { const d = vec(p.R, 3).normalize(); arm('L', place(p.R).addScaledVector(d, this.model.twoHand).add(v2.set(0.03, -0.02, -0.02)), d, vec(p.R, 6)); } else arm('L', place(p.L), vec(p.L, 3), vec(p.L, 6));
    for (const [s, k] of [['R', 'a'], ['L', 'b']]) {
      const target = b.hips.worldToLocal(this.root.localToWorld(place(p[k]))), out = s === 'R' ? -0.18 : 0.18, fwd = v2.set(out, lift ? 0.5 : 0, 1).applyQuaternion(b.hips.quaternion.clone().invert());
      reach(b[`th${s}`], b[`kn${s}`], dims.thigh, dims.shin, target, fwd.clone(), 1);
      b[`kn${s}`].updateWorldMatrix(true, false); const flat = this.root.getWorldQuaternion(new Q()).multiply(q1.setFromAxisAngle(v3.set(0, 1, 0), out * 1.6)); if (lift) flat.multiply(lift);
      const toe = Math.max(0, p[k][1] - 0.07) * 2.2; b[`ft${s}`].quaternion.copy(b[`kn${s}`].getWorldQuaternion(new Q()).invert().multiply(flat).multiply(q1.setFromAxisAngle(v3.set(1, 0, 0), toe)));
    }
  }
  weaponPoint(out = new V()) { return this.model.weapon.localToWorld(out.set(...this.model.tip)); }
  headPoint(out = new V()) { return this.model.bones.head.getWorldPosition(out); }
  setVisible(on) { this.root.visible = on; for (const c of this.model.cloths) c.mesh.visible = on; for (const t of this.trails) t.mesh.visible = on; }
  dispose() {
    this.root.removeFromParent(); this.root.traverse(o => o.geometry?.dispose()); for (const m of this.model.materials) { m.map?.dispose(); m.dispose(); }
    for (const c of this.model.cloths) { c.mesh.removeFromParent(); c.geometry.dispose(); } for (const t of this.trails) t.dispose();
  }
}

let glowTex;
export function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return glowTex = new THREE.CanvasTexture(c);
}
