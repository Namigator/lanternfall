// Everything drawn in 3D. Turns fight events into effects, flashes and shake; never changes the fight.
// Interface: new Stage(host, light) (light: phones, fewer pixels and a smaller shadow map) · load(progress) · cast(a, b) · preview(id) · handle(events, state) · cancel(key) · update(dt, info) · render() · fix(w, h) draws at a set size for a video, fix(null) goes back · onNumber/onCall/onSound hooks.
import { AimArrow } from './aim.js';
import * as THREE from 'three';
import { FxPlayer } from '../fx/FxPlayer.ts';
import { GameAssets } from '../fx/assets.ts';
import { BAKED } from '../fx/library.ts';
import { buildArena } from './arena.js';
import { FighterView, glowTexture } from './fighter.js';
import { createPost } from './post.js';
import { CameraRig } from './camera.js';
import { FIGHTERS } from '../data/fighters.js';
import { CUES, HIT_FX, ULT_FX } from '../data/cues.js';
import { Props } from './props.js';
import { eventKey } from '../net/rollback.js';

const V = THREE.Vector3, yawOf = (dx, dz) => Math.atan2(-dz, dx), IDLE = { x: 0, y: 0, z: 0, vx: 0, vz: 0, mx: 0, mz: 0, fx: 0, fz: 1, act: 'idle', t: 0, stun: 0, ward: 0, edge: 0, skin: 0, stack: 0 };
const zoneShader = {
  vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'varying vec2 vP; uniform vec3 uC; uniform float uK; uniform float uA; void main(){ float r = length(vP); float edge = smoothstep(0.93, 0.965, r) * smoothstep(1.0, 0.985, r); float fill = smoothstep(uK, uK - 0.05, r) * 0.2 + smoothstep(0.05, 0.0, abs(r - uK)) * 0.35; gl_FragColor = vec4(uC * (edge * 1.5 + fill), 1.0) * uA; }',
};

/** Effects that come from a rule instead of a move's own event list. */
const ALSO = { mage: ['arcaneStep'], tin: ['tinBlast'], dawn: ['dawnRing'] };

export class Stage {
  constructor(host, light = false) {
    this.light = light;
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    host.append(this.renderer.domElement);
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 700); this.rig = new CameraRig(this.camera);
    this.manager = new THREE.LoadingManager(); this.arena = buildArena(this.scene); if (light) this.arena.sun.shadow.mapSize.set(1024, 1024); this.fx = new FxPlayer(this.scene, new GameAssets(this.renderer, this.manager)); this.fx.lightScale = 0.55; this.fx.light = light; this.beat = 0;
    for (const b of BAKED) this.fx.add(b);
    this.post = createPost(this.renderer, this.scene, this.camera, light ? 2 : 4);
    this.views = new Map(); this.shown = []; this.handles = new Map(); this.bound = []; this.follow = []; this.queue = []; this.clock = 0; this.time = 0;
    this.onNumber = this.onCall = this.onSound = this.onFlash = () => {};
    this.zones = Array.from({ length: 16 }, () => { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.ShaderMaterial({ ...zoneShader, uniforms: { uC: { value: new THREE.Color() }, uK: { value: 0 }, uA: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.rotation.x = -Math.PI / 2; m.visible = false; this.scene.add(m); return m; });
    this.props = new Props(this.scene);
    this.arrow = new AimArrow(this.scene);
    this.dizzy = [0, 1].map(() => { const g = new THREE.Group(); for (let i = 0; i < 5; i++) { const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: '#ffd66b', blending: THREE.AdditiveBlending, depthWrite: false })); p.scale.setScalar(0.2); g.add(p); } g.visible = false; this.scene.add(g); return g; });
    // Phones have tiny, dense screens: a fixed number of pixels looks sharp there and costs the same on all of them.
    this.ratio = light ? Math.min(devicePixelRatio, 2, Math.sqrt(9e5 / (innerWidth * innerHeight))) : Math.min(devicePixelRatio, 1.5); this.slow = 0; this.resize(); addEventListener('resize', () => this.resize()); addEventListener('orientationchange', () => setTimeout(() => this.resize(), 350)); // iPhones report the old size at first.
  }
  fix(w, h) { this.fixed = w ? { w, h } : null; if (w) { this.wasRatio = this.ratio; this.ratio = 1; } else this.ratio = this.wasRatio; this.resize(); }
  resize() { const w = this.w = this.fixed?.w ?? innerWidth, h = this.h = this.fixed?.h ?? innerHeight; // Kept, because asking the page for its size every frame forces a layout.
    this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h, !this.fixed); this.post.resize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.arena.pts.material.uniforms.uPx.value = h * this.ratio; }

  #view(id, slot) { const k = `${slot}:${id}`; let v = this.views.get(k); if (!v) this.views.set(k, v = new FighterView(id, this.scene)); v.fresh = true; return v; }
  #show(list) { for (const v of this.views.values()) if (!list.includes(v)) v.setVisible(false); this.shown = list; }
  /** Puts two fighters on the stage and gets every effect they can cause ready, so the first cast does not stutter. */
  async cast(a, b) {
    this.clear(); this.#show([this.#view(a, 0), this.#view(b, 1)]);
    const need = new Map([['guardSpark', 2]]), want = (id, n) => need.set(id, Math.max(n, need.get(id) ?? 0));
    for (const id of [a, b]) {
      const d = FIGHTERS[id]; want(HIT_FX[d.element], 7); want(ULT_FX[d.element], 1); if (d.stack?.on === 'timing') want('hourDash', 2);
      for (const x of ALSO[id] ?? []) want(x, 1);
      for (const m of Object.values(d.moves)) { const n = {}; for (const e of m.events) if (e.fx) { n[e.fx] = (n[e.fx] ?? 0) + 1; want(e.fx, Math.min(4, n[e.fx])); } }
    }
    for (const [id, n] of need) this.fx.prepare(id, n);
    this.props.prepare([a, b]);
    await this.warm();
  }
  async warm() { this.fx.setAllVisible(true); this.props.showAll(true); try { await this.renderer.compileAsync(this.scene, this.camera); this.post.render(); } finally { this.fx.setAllVisible(false); this.props.showAll(false); } }
  preview(ids) { this.clear(); this.#show(ids.map((id, i) => this.#view(id, i))); }
  clear() { this.fx.stopAll(); this.props.clear(); this.handles.clear(); this.bound = []; this.follow = []; this.queue = []; this.rig.reset(); for (const z of this.zones) z.visible = false; }

  #play(id, pos, yaw, o = {}) {
    const cue = CUES[id] ?? {}, h = this.fx.play(id, { pos, yaw, from: cue.from ?? 0, speed: cue.speed ?? 1, dim: cue.dim ?? 1, scale: cue.scale ?? 1, ...o, onPresentation: p => { if (p.kind === 'shake') this.rig.shake(Math.min(0.4, p.amount * 5)); else this.onFlash(p.color, p.amount); } });
    return h;
  }
  #keep(e, h) { this.handles.set(eventKey(e), h); return h; }
  /** The network guessed wrong and this never happened: fade it out. */
  cancel(key) { this.handles.get(key)?.stop(5); this.queue = this.queue.filter(q => q.key !== key); this.handles.delete(key); }

  handle(events, s) { for (const e of events) this.#event(e, s); }
  #event(e, s) {
    const at = e.x === undefined ? null : new V(e.x, e.y ?? 1.2, e.z), who = e.who !== undefined ? FIGHTERS[s.f[e.who].id] : null;
    if (e.k === 'start') this.onSound(e.act[0] === 'l' ? 'swing' : who.element, { heavy: e.act === 'l3', soft: e.act[0] !== 'l' });
    else if (e.k === 'ult') {
      const f = s.f[e.who]; this.rig.cutTo(e.who); this.onSound('ult', { element: who.element });
      this.#play(ULT_FX[who.element], [f.x, f.y, f.z], yawOf(f.fx, f.fz), { live: true, speed: 1.5 });
    } else if (e.k === 'fx') {
      const cue = CUES[e.fx] ?? {}, h = this.#keep(e, this.#play(e.fx, [e.x + e.dx * (cue.ahead ?? 0), 0, e.z + e.dz * (cue.ahead ?? 0)], yawOf(e.dx, e.dz)));
      if (cue.bound) this.bound.push({ h, who: e.who, act: s.f[e.who].act, ahead: cue.ahead ?? 0 }); else if (e.mode === 'follow') this.follow.push({ h, who: e.who });
    } else if (e.k === 'shoot' && !e.fx) { if (e.look === 'rivet') this.onSound('swing'); }
    else if (e.k === 'shoot') this.#keep({ ...e, k: 'shoot' }, this.#play(e.fx, [e.x, 0, e.z], yawOf(e.dx, e.dz), { roll: e.roll ? [0, 0.7, -0.7, 1.2, -0.35, 1.57][e.roll] : 0 }));
    else if (e.k === 'shotEnd') this.handles.get(`shoot:${e.who}:${e.id}`)?.stop(5);
    else if (e.k === 'zone' && s.zones.some(z => z.id === e.id && z.prop === 'double')) { this.props.ghost(e.id, this.shown[e.who]); this.#delayed(e); }
    else if (e.k === 'zone' && e.fx) this.#delayed(e);
    else if (e.k === 'zoneHit') {
      if (e.heavy) { this.rig.shake(0.32); this.onSound('boom', { element: who.element }); }
      if (e.prop === 'mine') this.#play('tinBlast', [e.x, 0, e.z], 0, { live: true });
      if (who.element === 'tide') this.props.burst('column', e.x, e.z, who.color);
    }
    else if (e.k === 'hit') {
      const by = FIGHTERS[s.f[e.by].id];
      this.onNumber(at, e.dmg, { who: e.who, heavy: e.heavy, color: by.color });
      this.shown[e.who]?.hit(by.color, e.quiet ? 0.18 : e.heavy ? 0.5 : 0.36);
      if (!e.quiet) { this.#play(HIT_FX[by.element], [e.x, e.y - 0.15, e.z], 0, { from: 10, live: true, scale: e.heavy ? 0.85 : 0.55, dim: 0.75 }); this.rig.shake(e.heavy ? 0.42 : 0.22); this.onSound('hit', { heavy: e.heavy, element: by.element }); }
    } else if (e.k === 'burn') this.onNumber(at, e.dmg, { who: e.who, small: 1, color: '#ff9a3c' });
    else if (e.k === 'parry') { const f = s.f[e.who]; this.#play('guardSpark', [e.x, e.y, e.z], yawOf(f.fx, f.fz), { live: true, scale: 1.1 }); this.shown[e.who]?.hit('#ffffff', 0.8); this.rig.shake(0.3); this.onSound('parry'); this.onCall('Parry', e.who); this.onCall('Stunned', 1 - e.who, 'bad'); }
    else if (e.k === 'block') { const f = s.f[e.who]; this.#play('guardSpark', [e.x, e.y, e.z], yawOf(f.fx, f.fz), { live: true, scale: 0.45, dim: 0.6 }); this.onSound('block'); }
    else if (e.k === 'break') { this.rig.shake(0.5); this.onSound('break'); this.onCall('Guard broken', e.who, 'bad'); }
    else if (e.k === 'perfect') { this.onSound('perfect'); this.onCall('Perfect dodge', e.who); }
    else if (e.k === 'dodge') this.onSound('dodge');
    else if (e.k === 'escape') { const f = s.f[e.who]; this.#play('guardSpark', [f.x, 1.1, f.z], yawOf(-f.dx, -f.dz), { live: true, scale: 0.7, dim: 0.8 }); this.shown[e.who]?.hit(who.color, 0.4); this.onSound('perfect'); this.onCall('Broke free', e.who); }
    else if (e.k === 'counter') {
      const c = s.f[e.who], dx = e.x - c.x, dz = e.z - c.z, d = Math.hypot(dx, dz) || 1;
      this.#play('hourDash', [c.x, 0, c.z], yawOf(dx, dz), { live: true, scale: Math.max(0.35, d / 6) }); this.#play('hitStorm', [e.x, 1, e.z], 0, { from: 10, live: true, scale: 1 });
      this.onNumber(at, e.dmg, { who: 1 - e.who, heavy: 1, color: who.color }); this.shown[1 - e.who]?.hit(who.color, 1); this.rig.shake(0.55); this.onSound('parry'); this.onSound('storm', {}); this.onCall('Dead Beat', e.who);
    } else if (e.k === 'reflect') { this.handles.get(`shoot:${e.from}:${e.id}`)?.stop(5); this.shown[e.who]?.hit(who.color, 0.5); this.onSound('parry'); this.onCall('Sent back', e.who); }
    else if (e.k === 'absorb') { this.shown[e.who]?.hit(who.color, 0.3); this.onSound('block'); }
    else if (e.k === 'freeze') { this.#play('hitFrost', [e.x, 1, e.z], 0, { from: 10, live: true }); this.rig.shake(0.3); this.onSound('break'); this.onCall('Frozen', e.who, 'bad'); }
    else if (e.k === 'root') { this.onSound('block'); this.onCall('Held', e.who, 'bad'); }
    else if (e.k === 'heal') this.onNumber(at, `+${e.hp}`, { who: -1, small: 1, color: '#8df0a0' });
    else if (e.k === 'blink') this.#play('arcaneStep', [e.x, 0, e.z], 0);
    else if (e.k === 'swap') { this.rig.shake(0.2); this.onSound('perfect'); this.onCall('Traded places', e.who); }
    else if (e.k === 'grace') { this.#play('dawnRing', [e.x, 0, e.z], 0, { live: true }); this.shown[e.who]?.hit('#fff0b0', 1); this.rig.shake(0.5); this.onSound('ult', { element: 'dawn' }); this.onCall('Second Dawn', e.who); }
    else if (e.k === 'stack') this.onSound('stack', { n: e.n });
    else if (e.k === 'ko') { this.rig.shake(0.8); this.onSound('ko'); }
  }

  /** A zone's effect starts so that it lands when the zone does. */
  #delayed(e) {
    const lead = (CUES[e.fx]?.impact ?? CUES[e.fx]?.from ?? 0) - (CUES[e.fx]?.impact ? e.delay : 0), key = eventKey(e), go = () => this.handles.set(key, this.#play(e.fx, [e.x, 0, e.z], yawOf(e.dx, e.dz), { from: Math.max(0, lead) }));
    if (lead < 0) this.queue.push({ at: this.clock - lead, go, key }); else go();
  }

  /** info: {mode, state, side, alpha, frozen}. Without a state, the shown fighters idle in the menu. */
  update(dt, info) {
    const s = info.state; this.time += dt; this.clock += info.frozen ? 0 : dt * 60;
    for (const q of this.queue.filter(q => q.at <= this.clock)) q.go(); this.queue = this.queue.filter(q => q.at > this.clock);
    this.shown.forEach((v, i) => {
      const n = this.shown.length, menu = n > 1 ? { ...IDLE, x: i ? 1.5 : -1.5, fx: i ? -1 : 1, fz: 0 } : { ...IDLE, fx: info.turn ? Math.sin(info.turn) : -0.32, fz: info.turn ? -Math.cos(info.turn) : -0.95 };
      const f = s ? s.f[i] : menu; v.update(f, info.frozen ? dt * 0.12 : dt, { alpha: info.frozen ? 0 : info.alpha ?? 0, winner: s ? s.phase === 'over' && s.matchWinner === i || s.phase === 'ko' && s.winner === i && s.phaseT > 40 : false, still: !s });
      // The lamp and the clock glow brighter with every stack, so both players can read the threat.
      v.glow?.scale.setScalar(0.8 + 0.24 * (f.stack ?? 0));
    });
    this.dizzy.forEach((g, i) => { const f = s?.f[i], v = this.shown[i]; g.visible = !!f && !!f.locked && f.act === 'hurt' && !!v; if (!g.visible) return; v.headPoint(g.position); g.position.y += 0.34; g.children.forEach((p, k) => { const a = this.time * 5 + k / 5 * Math.PI * 2; p.position.set(Math.cos(a) * 0.34, Math.sin(a * 2) * 0.04, Math.sin(a) * 0.34); }); });
    if (s) {
      this.bound = this.bound.filter(b => { const f = s.f[b.who]; if (!b.h.alive) return false; if (f.act !== b.act) { b.h.stop(10); return false; } const p = this.shown[b.who].pos; b.h.moveTo([p.x + f.fx * b.ahead, 0, p.z + f.fz * b.ahead], yawOf(f.fx, f.fz)); return true; });
      this.follow = this.follow.filter(b => { if (!b.h.alive) return false; const p = this.shown[b.who].pos; b.h.moveTo([p.x, p.y, p.z]); return true; });
      this.zones.forEach((m, i) => { const z = s.zones[i]; m.visible = !!z && !!z.radius; if (!m.visible) return; const u = m.material.uniforms; m.position.set(z.x, 0.03 + i * 0.002, z.z); m.scale.setScalar(z.trap && z.t >= z.delay ? z.trap : z.radius); u.uC.value.set(FIGHTERS[s.f[z.who].id].color); u.uK.value = Math.min(1, z.t / z.delay); u.uA.value = z.t < z.delay ? 0.9 : 0.35; });
    }
    { const a = s && s.phase === 'fight' && info.arrow; this.arrow.update(this.shown[info.side ?? 0]?.pos, a ? a.yaw : null, a?.length, a && FIGHTERS[s.f[info.side].id].color); }
    this.props.update(s, this.shown, info.frozen ? 0 : dt, info.frozen ? 0 : info.alpha ?? 0);
    const pos = this.shown.map(v => v.pos); if (pos.length === 1) pos.push(pos[0]);
    this.rig.update(dt, { mode: info.mode, state: s, side: info.side ?? 0, aim: info.aim, high: info.high, wide: info.wide, clear: info.clear, pos, aspect: this.camera.aspect, small: this.h <= 520 || this.w <= 1100 });
    this.camera.updateMatrixWorld();
    this.fx.update(info.frozen ? 0 : dt * 60, this.camera, dt * 60 * (info.frozen ? 0.55 : 1));
    this.arena.update(this.time); if (pos.length) this.arena.focus((pos[0].x + pos[1].x) / 2, (pos[0].z + pos[1].z) / 2);
    if (this.light && !this.fixed) { this.renderer.shadowMap.autoUpdate = false; this.renderer.shadowMap.needsUpdate = (this.beat ^= 1) === 1; }
    this.#quality(dt);
  }
  /** Drops the resolution a step when the machine cannot hold the frame rate. */
  #quality(dt) { if (this.fixed) return; this.slow = dt > 0.024 ? this.slow + 1 : Math.max(0, this.slow - 0.5); const low = this.light ? 0.6 : 0.75; if (this.slow > (this.light ? 40 : 70) && this.ratio > low) { this.ratio = Math.max(low, this.ratio - 0.25); this.slow = 0; this.resize(); } }
  /** World point to CSS pixels, or null behind the camera. */
  project(p) { const v = p.clone().project(this.camera); return v.z > 1 ? null : [(v.x + 1) / 2 * this.w, (1 - v.y) / 2 * this.h]; }
  render() { this.post.render(); }
}
