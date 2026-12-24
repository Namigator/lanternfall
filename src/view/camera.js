// Camera rig: behind the player, turned by the mouse, with cuts for the intro, ultimates, knock-outs and menus.
// Interface: new CameraRig(camera) · update(dt, view) · shake(amount) · cutTo(side) · reset(). `view` = {mode, state, side, aim: {yaw, pitch}, pos: [V3, V3], aspect, small, high, wide}. `wide`: the replay camera. `clear`: keep lantern posts out of the way (videos from a player's side). `high`: yaw of the phone camera, or null for the mouse camera. `small`: the select panels leave less room, left of the middle.
import * as THREE from 'three';
import { Broadcast } from './broadcast.js';
import { POSTS } from './arena.js';

const V = THREE.Vector3, UP = new V(0, 1, 0), ease = u => u * u * (3 - 2 * u), clamp01 = u => Math.min(1, Math.max(0, u));
const frame = (pos, look, fov) => ({ pos, look, fov });
const blend = (a, b, u) => frame(a.pos.clone().lerp(b.pos, u), a.look.clone().lerp(b.look, u), a.fov + (b.fov - a.fov) * u);

export class CameraRig {
  constructor(camera) { this.camera = camera; this.now = null; this.trauma = 0; this.motion = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.25 : 1; this.anchor = null; this.cut = null; this.time = 0; this.wide = new Broadcast(); }
  reset() { this.wide.reset(); this.now = null; this.anchor = null; this.cut = null; this.trauma = 0; this.pull = null; }
  shake(n) { this.trauma = Math.min(1, this.trauma + n); }
  cutTo(side) { this.cut = { side, t: 0 }; }

  /** Follows the player's position softly and the mouse exactly: a camera that lags behind the hand feels broken. */
  #free(p, aim, dt, aspect) {
    this.anchor ??= p.clone(); this.anchor.lerp(p, 1 - Math.exp(-dt * 16));
    const flat = Math.cos(aim.pitch), dir = new V(Math.sin(aim.yaw) * flat, -Math.sin(aim.pitch), Math.cos(aim.yaw) * flat), right = new V(-Math.cos(aim.yaw), 0, Math.sin(aim.yaw));
    const pos = new V(this.anchor.x, 1.6 + this.anchor.y * 0.6, this.anchor.z).addScaledVector(right, aspect < 1 ? 0.5 : 1.05).addScaledVector(dir, -4.1); pos.y = Math.max(0.4, pos.y);
    return frame(pos, pos.clone().addScaledVector(dir, 10), 55);
  }
  /** Phones: above and behind, always facing the same way. It leans toward the opponent and backs off to keep both in the picture. */
  #high(me, foe, yaw, dt, aspect) {
    const dir = new V(Math.sin(yaw), 0, Math.cos(yaw)), right = new V(-dir.z, 0, dir.x), a = new V(me.x, 0, me.z), b = new V(foe.x, 0, foe.z), fov = 46, wide = Math.tan(this.#fit(fov, aspect) * Math.PI / 360) * aspect;
    const want = a.clone().lerp(b, 0.4), low = want.dot(dir) - Math.min(a.dot(dir), b.dot(dir)), side = Math.max(...[a, b].map(v => Math.abs(v.clone().sub(want).dot(right))));
    const back = Math.min(11, Math.max(0.01, (low - 2.5) * 1.4, side * 1.2 / wide - 9.5));
    // When even that is too narrow, the player's own fighter stays in view, and clear of the buttons on a phone held sideways.
    const off = a.clone().sub(want).dot(right), deep = (7.6 + back + a.clone().sub(want).dot(dir)) * 0.85 + (5.8 + back * 0.5) * 0.53, room = deep * wide * (aspect > 1 ? 0.22 : 0.72); if (Math.abs(off) > room) want.addScaledVector(right, off - Math.sign(off) * room);
    if (!this.anchor || !this.pull) { this.anchor = want.clone(); this.back = back; this.pull = new V(); this.backPull = 0; }
    // A damped spring starts and stops gently, so a dash, a knockback or a network correction never jerks the picture.
    for (let left = Math.min(dt, 0.1), W = 4.2; left > 1e-5;) {
      const h = Math.min(left, 1 / 120); left -= h;
      this.pull.addScaledVector(want.clone().sub(this.anchor).multiplyScalar(W * W).addScaledVector(this.pull, -2 * W), h); this.anchor.addScaledVector(this.pull, h);
      this.backPull += ((back - this.back) * W * W - 2 * W * this.backPull) * h; this.back += this.backPull * h;
    }
    const pos = this.anchor.clone().addScaledVector(dir, -7.6 - this.back); pos.y = 6.4 + this.back * 0.5;
    return frame(pos, this.anchor.clone().addScaledVector(dir, 1.6 - this.back * 0.3).setY(0.6), fov);
  }
  /** Portrait and narrow windows need a wider view to keep both fighters in frame. */
  #fit(fov, aspect) { return fov * (aspect < 1.4 ? Math.min(1.5, 1.4 / aspect) ** 0.7 : 1); }
  /** Side view that holds both fighters. */
  #wide(a, b, turn, k = 1) {
    const mid = a.clone().add(b).multiplyScalar(0.5), d = Math.hypot(a.x - b.x, a.z - b.z), ang = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2 + turn, r = (3.6 + d * 0.75) * k;
    return frame(new V(mid.x + Math.sin(ang) * r, 1.5, mid.z + Math.cos(ang) * r), new V(mid.x, 0.95, mid.z), 42);
  }
  /** How far out to start drawing so that no lantern post stands between the camera and the fighter. */
  #past(me) {
    const c = this.camera.position, x = this.now.look.x - c.x, z = this.now.look.z - c.z, l = Math.hypot(x, z) || 1, stop = ((me.x - c.x) * x + (me.z - c.z) * z) / l - 0.55; let near = 0.1;
    for (const [px, pz] of POSTS) { const deep = ((px - c.x) * x + (pz - c.z) * z) / l, off = Math.abs((px - c.x) * z - (pz - c.z) * x) / l; if (deep > -0.5 && deep + 0.3 < stop && off < Math.max(0, deep) * 1.1 + 0.8) near = Math.max(near, deep + 0.3); }
    return near;
  }
  #front(p, f, dist, side, height, look, fov) { const r = new V(f.fz, 0, -f.fx); return frame(new V(p.x + f.fx * dist, p.y + height, p.z + f.fz * dist).addScaledVector(r, side), new V(p.x, p.y + look, p.z), fov); }

  update(dt, view) {
    this.time += dt; this.trauma = Math.max(0, this.trauma - dt * 1.7);
    const { mode, state: s, side, pos } = view, tall = view.aspect < 0.8; let goal, rate = 9, snap = !this.now;
    // An upright phone's menus cover the lower half, so there the fighters stand in the upper part of the picture.
    if (mode === 'title' && tall) { const a = Math.sin(this.time * 0.07) * 0.35 + Math.PI; goal = frame(new V(Math.sin(a) * 8.6, 1.4, Math.cos(a) * 8.6), new V(0, 0.1, 0), 46); rate = 2; }
    else if (mode === 'select' && tall) { goal = frame(new V(0, 1.5, -7), new V(0, -0.62, 0), 36); rate = 5; }
    else if (mode === 'title') { const a = Math.sin(this.time * 0.07) * 0.35 + Math.PI; goal = frame(new V(Math.sin(a) * 7.4 + 1.6, 1.15, Math.cos(a) * 7.4), new V(2.3, 1.9, 0), 46); rate = 2; }
    else if (mode === 'select') { const x = view.small ? -0.45 : 0.15; goal = frame(new V(x, 1.35, -4.3), new V(x, 1.12, 0), 36); rate = 5; }
    else {
      const me = pos[side], foe = pos[1 - side]; goal = view.wide ? this.wide.update(me, foe, dt, view.aspect) : view.high == null ? this.#free(me, view.aim, dt, view.aspect) : this.#high(me, foe, view.high, dt, view.aspect); let exact = s.phase === 'fight';
      if (s.phase === 'intro') {
        const u = s.phaseT / 130;
        if (s.round === 1) { const a = this.#front(foe, s.f[1 - side], 3.1, 0.9 - u, 1.35, 1.2, 36); goal = u < 0.42 ? a : blend(this.#wide(me, foe, -0.5, 1.15), goal, ease(clamp01((u - 0.42) / 0.5))); rate = 30; if (u >= 0.42 && !this.swept) { this.swept = true; snap = true; } }
        else { goal = blend(this.#wide(me, foe, -0.4), goal, ease(clamp01(u * 1.3))); rate = 30; }
      } else this.swept = false;
      if (s.phase === 'ko' && view.wide) exact = true; else if (s.phase === 'ko') { goal = this.#wide(pos[0], pos[1], -0.45 + s.phaseT * 0.0032, 0.92); rate = 3.2; }
      if (s.phase === 'over') { const w = s.matchWinner < 0 ? side : s.matchWinner; goal = this.#front(pos[w], s.f[w], 3.4, 0.5 + Math.sin(this.time * 0.25) * 0.4, 1.3, 1.15, 38); rate = 2.5; }
      if (view.high != null && s.phase === 'fight') this.cut = null; // The fixed phone view stays put during ultimates too.
      if (this.cut) {
        this.cut.t += dt; const w = this.cut.side, u = this.cut.t;
        if (s.freeze > 0 || u < 0.1) { exact = false; goal = this.#front(pos[w], s.f[w], 2.5 - u * 0.5, -0.75 + u * 0.35, 1.05, 1.3, 38); snap ||= !this.cut.on; this.cut.on = true; rate = 30; } else { this.cut = null; snap = true; }
      }
      snap ||= exact;
    }
    const fov = this.#fit(goal.fov, view.aspect);
    if (snap) this.now = frame(goal.pos.clone(), goal.look.clone(), fov);
    else { const k = 1 - Math.exp(-dt * rate); this.now.pos.lerp(goal.pos, k); this.now.look.lerp(goal.look, k); this.now.fov += (fov - this.now.fov) * k; }
    const q = this.trauma ** 2 * this.motion, t = this.time * 31, cam = this.camera;
    cam.position.copy(this.now.pos); cam.position.y = Math.max(0.35, cam.position.y); cam.lookAt(this.now.look);
    cam.position.x += Math.sin(t * 1.1) * q * 0.22; cam.position.y += Math.sin(t * 1.37 + 2) * q * 0.2; cam.rotateZ(Math.sin(t * 0.93 + 4) * q * 0.045);
    // From above, the lanterns strung round the ring hang between the camera and the fight: start drawing past them.
    const near = mode !== 'title' && mode !== 'select' && view.high != null && s.phase === 'fight' && !this.cut ? 5.5 : view.clear && s?.phase === 'fight' && !this.cut ? this.#past(pos[side]) : 0.1;
    if (Math.abs(cam.fov - this.now.fov) > 0.01 || cam.near !== near) { cam.near = near; cam.fov = this.now.fov; cam.updateProjectionMatrix(); }
  }
}
