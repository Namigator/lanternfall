// Plays effects baked by tools/bake-fx.ts, with VFX Studio's own particle simulation, shaders and ribbon geometry.
// Interface: new FxPlayer(renderer, scene, assets) · add(baked) · play(id, {pos, yaw, speed, scale, from, hold}) -> handle
// · handle.stop(ticks) / handle.moveTo(pos, yaw) · update(ticks, camera). Owns a fixed set of point lights, because
// changing the number of lights in a three.js scene recompiles every lit material.
import * as THREE from 'three';
import { ParticleSimulation, PARTICLE_DT, type ParticleState } from '../../vendor/vfx/runtime/particles.ts';
import { spriteMaterial, meshMaterial, materialFor } from '../../vendor/vfx/render/previewMaterials.ts';
import { RIBBON_VERTEX, RIBBON_FRAGMENT } from '../../vendor/vfx/render/previewShaders.ts';
import { RibbonGeometry, ribbonSoftness, ribbonWidthShape, DEFAULT_RIBBON_END_FADE } from '../../vendor/vfx/render/RibbonGeometry.ts';
import { compileLifeCurve, compileLifeGradient, lifeFraction, sampleLifeCurve, sampleLifeGradient } from '../../vendor/vfx/render/billboardLife.ts';
import { TrailHistory } from '../../vendor/vfx/render/particleTrails.ts';
import { spiralPoints } from '../../vendor/vfx/render/trailSpiral.ts';
import { lightIntensityAt } from '../../vendor/vfx/graph/lightIntensity.ts';
import { spriteCellBlend } from '../../vendor/vfx/assets/spriteLibrary.ts';
import { layerRenderOrder } from '../../vendor/vfx/render/layerOrder.ts';
import { fnv1a32Utf8 } from '../../vendor/vfx/runtime/random.ts';

type Baked = { id: string; ticks: number; pools: Record<string, number>; plan: any; ribbons: any[] };
export type PlayOptions = { pos: [number, number, number]; yaw?: number; speed?: number; scale?: number; from?: number; to?: number; dim?: number; roll?: number; live?: boolean; onPresentation?: (p: { kind: 'shake' | 'flash'; amount: number; color: string }) => void };
export type FxHandle = { readonly id: string; readonly alive: boolean; stop(fadeTicks?: number): void; moveTo(pos: [number, number, number], yaw?: number): void };

const LIGHTS = 5;
const rgba = new Float32Array(4), UP = new THREE.Vector3(0, 1, 0);

class Instance {
  readonly group = new THREE.Group();
  readonly time = { value: 0 };
  readonly data: Baked;
  readonly sprites: any[] = []; readonly trails: any[] = []; readonly meshes: any[] = []; readonly ribbons: any[] = []; readonly lights: any[] = [];
  sims = new Map<string, any>(); snaps = new Map<string, ParticleState[]>();
  tick = 0; carry = 0; speed = 1; end = 0; dim = 1; fade = 0; fadeLeft = -1; alive = false; serial = 0; live = false; roll = 0; skip = false;
  onPresentation?: PlayOptions['onPresentation'];

  constructor(data: Baked, assets: any, quad: THREE.PlaneGeometry) {
    this.data = data;
    const plan = data.plan;
    for (const layer of plan?.layers ?? []) {
      const pool = Math.max(1, data.pools[layer.systemId] ?? 1), geometry = quad.clone();
      const attrs: Record<string, THREE.InstancedBufferAttribute> = {};
      for (const [name, size] of [['lifeOpacity', 1], ['lifeColor', 3], ['spinAngle', 1], ['worldVelocity', 3], ['cell', 1], ['cellMix', 2], ['lifeSeed', 2]] as const) {
        attrs[name] = new THREE.InstancedBufferAttribute(new Float32Array(pool * size), size).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
        geometry.setAttribute(name, attrs[name]);
      }
      const material = spriteMaterial(layer, assets, this.time), mesh = new THREE.InstancedMesh(geometry, material, pool);
      this.#mount(mesh, layer);
      this.sprites.push({ layer, mesh, material, attrs, pool, size: compileLifeCurve(layer.sizeOverLife), opacity: compileLifeCurve(layer.opacityOverLife), color: compileLifeGradient(layer.colorOverLife) });
    }
    for (const layer of plan?.trails ?? []) {
      const ribbon = new RibbonGeometry({ maxPoints: 65536, initialPoints: 64 }), material = this.#ribbonMaterial(layer, 0, assets), mesh = new THREE.Mesh(ribbon.geometry, material);
      this.#mount(mesh, layer);
      this.trails.push({ layer, ribbon, mesh, material, history: new TrailHistory(layer.historyTicks, layer.maxPoints, layer.systemId === layer.nodeId) });
    }
    for (const layer of plan?.meshes ?? []) {
      const pool = Math.max(1, data.pools[layer.systemId] ?? 1), material = meshMaterial(layer, assets), mesh = new THREE.InstancedMesh(assets.mesh(layer), material, pool);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(pool * 3).fill(1), 3);
      this.#mount(mesh, layer);
      this.meshes.push({ layer, mesh, material, pool, size: compileLifeCurve(layer.sizeOverLife), color: compileLifeGradient(layer.colorOverLife) });
    }
    for (const layer of data.ribbons) {
      const ribbon = new RibbonGeometry({ maxPoints: 65536, initialPoints: 256 }), material = this.#ribbonMaterial(layer, 1, assets), mesh = new THREE.Mesh(ribbon.geometry, material);
      this.#mount(mesh, layer);
      // Baked rows [width, opacity, tint, xyz...] become PathData once, not every frame.
      const frames = layer.frames.map(([width, paths]: any) => ({ width, paths: paths.map(([w, o, tint, flat]: any, i: number) => ({ id: `p${i}`, widthScale: w, opacityScale: o, ...(tint ? { tint } : {}), points: Array.from({ length: flat.length / 3 }, (_, k) => [flat[k * 3], flat[k * 3 + 1], flat[k * 3 + 2]]) })) }));
      this.ribbons.push({ layer, ribbon, mesh, material, frames, cursor: 0 });
    }
    for (const layer of plan?.lights ?? []) this.lights.push({ layer, curve: compileLifeCurve(layer.intensityOverWindow), color: new THREE.Color().setStyle(layer.color.srgb), intensity: 0, position: new THREE.Vector3() });
    this.group.visible = false;
  }

  #mount(mesh: THREE.Mesh, layer: any): void {
    mesh.frustumCulled = false;
    mesh.renderOrder = layerRenderOrder(layer.renderOrderOffset, layer.visualOrder);
    if ((mesh as THREE.InstancedMesh).isInstancedMesh) { (mesh as THREE.InstancedMesh).instanceMatrix.setUsage(THREE.DynamicDrawUsage); (mesh as THREE.InstancedMesh).count = 0; }
    this.group.add(mesh);
  }

  #ribbonMaterial(layer: any, fadeHead: number, assets: any): THREE.ShaderMaterial {
    const m = materialFor(RIBBON_VERTEX, RIBBON_FRAGMENT, layer), sheet = layer.sprite?.sheet;
    m.side = THREE.DoubleSide;
    const u: Record<string, unknown> = {
      uSoftness: ribbonSoftness(layer.blend), uEndFade: layer.endFade ?? DEFAULT_RIBBON_END_FADE, uFadeHead: fadeHead, uUseTex: sheet ? 1 : 0, uTex: sheet ? assets.sprite(sheet.file) : null,
      uGrid: new THREE.Vector2(sheet?.columns ?? 1, sheet?.rows ?? 1), uVariant: layer.sprite?.variant ?? -1, uTile: layer.uvMode === 'tile' ? layer.uvTileLength : 0,
      uScroll: new THREE.Vector2(layer.uvAnim?.scroll[0] ?? 0, layer.uvAnim?.scroll[1] ?? 0), uDistort: layer.uvAnim?.distort ?? 0, uNoise: layer.uvAnim?.distort ? assets.noise() : null, uLiquid: layer.liquid ?? 0,
    };
    for (const [k, value] of Object.entries(u)) m.uniforms[k] = { value };
    m.uniforms.uTime = this.time;
    return m;
  }

  start(o: PlayOptions): void {
    this.serial++;
    this.alive = true; this.group.visible = true;
    this.skip = false; this.tick = 0; this.carry = 0; this.speed = o.speed ?? 1; this.dim = o.dim ?? 1; this.fadeLeft = -1; this.fade = 0;
    this.live = !!o.live; this.roll = o.roll ?? 0; this.end = Math.min(this.data.ticks, o.to ?? Infinity); this.onPresentation = o.onPresentation;
    this.place(o.pos, o.yaw ?? 0); this.group.scale.setScalar(o.scale ?? 1);
    this.sims.clear(); this.snaps.clear();
    for (const s of this.data.plan?.systems ?? []) { const c = ParticleSimulation.create(s.descriptor, { maxLiveParticles: 30000 }); if (c.ok) this.sims.set(s.id, c.value); }
    for (const t of this.trails) t.history.clear();
    for (const r of this.ribbons) r.cursor = 0;
    for (let i = 0; i < (o.from ?? 0); i++) this.step(true);
  }

  /** `roll` tilts the effect around its own line of flight, 1.1 m above its origin. */
  place(pos: [number, number, number], yaw = this.group.rotation.y): void {
    const lift = 1.1, r = this.roll, side = lift * Math.sin(r);
    this.group.rotation.set(r, yaw, 0, 'YXZ');
    this.group.position.set(pos[0] - side * Math.sin(yaw), pos[1] + lift * (1 - Math.cos(r)), pos[2] - side * Math.cos(yaw));
  }

  step(silent = false): void {
    for (const [id, sim] of this.sims) {
      if (sim.tick >= sim.descriptor.durationTicks) { this.snaps.set(id, []); continue; }
      sim.step();
      const particles = sim.snapshot().particles;
      this.snaps.set(id, particles);
      for (const t of this.trails) if (t.layer.systemId === id) t.history.push(sim.tick, particles);
    }
    this.tick++;
    if (!silent && this.onPresentation) {
      const p = this.data.plan?.presentation;
      for (const f of p?.flashes ?? []) if (f.tick === this.tick) this.onPresentation({ kind: 'flash', amount: f.alpha, color: f.color.srgb });
      for (const f of p?.impulses ?? []) if (f.tick === this.tick) this.onPresentation({ kind: 'shake', amount: f.translation, color: '' });
    }
  }

  advance(ticks: number, camera: THREE.Camera, light = false): void {
    this.carry += ticks * this.speed;
    while (this.carry >= 1) { this.carry -= 1; this.step(); if (this.fadeLeft > 0) this.fadeLeft--; }
    if (this.tick >= this.end || this.fadeLeft === 0) { this.alive = false; this.group.visible = false; for (const l of this.lights) l.intensity = 0; return; }
    const alpha = this.carry, step = alpha * PARTICLE_DT, dim = this.dim * (this.fadeLeft > 0 ? this.fadeLeft / this.fade : 1);
    this.time.value = (this.tick + alpha) * PARTICLE_DT;
    this.group.updateMatrixWorld(true);
    // Ribbons are turned toward the camera in the group's own space, so the group can be placed and turned freely.
    const eye = this.group.worldToLocal(camera.getWorldPosition(new THREE.Vector3())), cameraPosition: [number, number, number] = [eye.x, eye.y, eye.z];
    this.#sprites(alpha, step, cameraPosition, dim);
    this.#meshes(alpha, step, dim);
    const t = this.tick + alpha;
    for (const l of this.lights) {
      l.intensity = lightIntensityAt(l.layer, l.curve, t) * dim;
      const tr = l.layer.track, p = tr ? tr.positions[Math.max(0, Math.min(tr.positions.length - 1, Math.floor(t) - tr.startTick))] : l.layer.position;
      this.group.localToWorld(l.position.set(p[0], p[1], p[2]));
    }
    if (light && this.skip) { this.skip = false; return; }
    this.skip = true;
    for (const t of this.trails) {
      const heads = new Map<string, any>();
      for (const p of this.snaps.get(t.layer.systemId) ?? []) heads.set(p.id, [p.position[0] + p.velocity[0] * step, p.position[1] + p.velocity[1] * step, p.position[2] + p.velocity[2] * step]);
      let paths = t.history.paths(this.sims.get(t.layer.systemId)?.tick ?? 0, heads);
      if (t.layer.spiral) paths = paths.map((p: any) => ({ ...p, points: spiralPoints(p.points, t.layer.spiral, this.time.value) }));
      t.material.uniforms.uDim.value = dim;
      t.mesh.visible = paths.length > 0;
      if (paths.length) t.ribbon.update(paths, { cameraPosition, width: t.layer.width, endFade: t.layer.endFade, fadeHead: false, ...ribbonWidthShape(t.layer.widthOverTrail) });
    }
    for (const r of this.ribbons) {
      while (r.cursor + 1 < r.layer.keys.length && r.layer.keys[r.cursor + 1] <= this.tick) r.cursor++;
      const f = r.frames[r.cursor];
      r.material.uniforms.uDim.value = dim;
      r.mesh.visible = !!f && f.paths.length > 0;
      if (r.mesh.visible) r.ribbon.update(f.paths, { cameraPosition, width: f.width, endFade: r.layer.endFade, ...ribbonWidthShape(r.layer.widthOverPath) });
    }
  }

  #sprites(alpha: number, step: number, eye: number[], dim: number): void {
    for (const l of this.sprites) {
      let list = this.snaps.get(l.layer.systemId) ?? [];
      if (l.layer.blend === 'normal' && list.length > 1) {
        const d = (q: ParticleState) => (q.position[0] - eye[0]) ** 2 + (q.position[1] - eye[1]) ** 2 + (q.position[2] - eye[2]) ** 2;
        list = list.map(q => [d(q), q] as const).sort((a, b) => b[0] - a[0]).map(e => e[1]);
      }
      const n = Math.min(list.length, l.pool), m = l.mesh.instanceMatrix.array as Float32Array, a = l.attrs, sp = l.layer.sprite;
      for (let i = 0; i < n; i++) {
        const p: any = list[i], u = lifeFraction(p.ageTicks, p.lifetimeTicks, alpha), age = (p.ageTicks + alpha) * PARTICLE_DT;
        if (sp) {
          const b = spriteCellBlend(sp.sheet, sp.mode, sp.fps, u, age, fnv1a32Utf8(p.parentRandomKey) / 4294967296, sp.randomStart, sp.variant, sp.loop !== false);
          a.cell.array[i] = b.cell; a.cellMix.array[i * 2] = b.next; a.cellMix.array[i * 2 + 1] = sp.crossfade ? b.t : 0;
        }
        a.lifeSeed.array[i * 2] = u; a.lifeSeed.array[i * 2 + 1] = (fnv1a32Utf8(p.id) % 4096) / 4096;
        sampleLifeGradient(l.color, u, rgba);
        a.lifeColor.array.set([rgba[0], rgba[1], rgba[2]], i * 3);
        a.lifeOpacity.array[i] = sampleLifeCurve(l.opacity, u) * rgba[3];
        a.spinAngle.array[i] = p.rotation === undefined ? 0 : p.rotation + (p.angularVelocity ?? 0) * age;
        a.worldVelocity.array.set(p.velocity, i * 3);
        const o = i * 16, s = p.size * sampleLifeCurve(l.size, u);
        m[o] = m[o + 5] = m[o + 10] = s; m[o + 15] = 1;
        for (let k = 0; k < 3; k++) m[o + 12 + k] = p.position[k] + p.velocity[k] * step;
      }
      l.mesh.count = n; l.mesh.visible = n > 0; l.material.uniforms.uDim.value = dim;
      if (n) for (const at of [l.mesh.instanceMatrix, ...Object.values(a)] as THREE.InstancedBufferAttribute[]) { at.clearUpdateRanges(); at.addUpdateRange(0, n * at.itemSize); at.needsUpdate = true; }
    }
  }

  #meshes(alpha: number, step: number, dim: number): void {
    const q = new THREE.Quaternion(), yaw = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), mt = new THREE.Matrix4(), ax = new THREE.Vector3(), c = new THREE.Color();
    for (const m of this.meshes) {
      const list = this.snaps.get(m.layer.systemId) ?? [], n = Math.min(list.length, m.pool), L = m.layer;
      for (let i = 0; i < n; i++) {
        const pt: any = list[i], u = lifeFraction(pt.ageTicks, pt.lifetimeTicks, alpha), h = fnv1a32Utf8(pt.parentRandomKey);
        p.set(pt.position[0] + pt.velocity[0] * step, pt.position[1] + pt.velocity[1] * step, pt.position[2] + pt.velocity[2] * step);
        if (L.orientation === 'fixed') q.setFromUnitVectors(UP, ax.set(...(L.direction ?? [0, 1, 0]) as [number, number, number]));
        else if (L.orientation === 'upright') { const y = (h & 1023) / 1023 * Math.PI * 2, lean = ((h >>> 10) & 1023) / 1023 * (L.tilt ?? 0.2), d = ((h >>> 20) & 1023) / 1023 * Math.PI * 2; q.setFromAxisAngle(ax.set(Math.cos(d), 0, Math.sin(d)), lean).multiply(yaw.setFromAxisAngle(UP, y)); }
        else if (L.orientation === 'velocity' && Math.hypot(...(pt.velocity as [number, number, number])) > 1e-6) q.setFromUnitVectors(UP, ax.set(...(pt.velocity as [number, number, number])).normalize());
        else { const a = (h & 1023) / 1023 * Math.PI * 2, b = ((h >>> 10) & 1023) / 1023 * 2 - 1, r = Math.sqrt(1 - b * b); q.setFromAxisAngle(ax.set(r * Math.cos(a), b, r * Math.sin(a)), (pt.rotation ?? (h >>> 20) / 4096 * Math.PI * 2) + (pt.angularVelocity ?? 0) * (pt.ageTicks + alpha) * PARTICLE_DT); }
        // Solid pieces have no opacity to fade, so a stopped effect shrinks them.
        const k = pt.size * L.scale * sampleLifeCurve(m.size, u) * dim;
        m.mesh.setMatrixAt(i, mt.compose(p, q, s.set(k, k * (L.scaleY ?? 1), k)));
        sampleLifeGradient(m.color, u, rgba);
        const cv = L.surface?.variation ?? 0, shade = 1 + cv * 0.4 * ((((h >>> 3) & 255) / 255) * 2 - 1);
        m.mesh.setColorAt(i, c.setRGB(rgba[0] * shade, rgba[1] * shade, rgba[2] * shade));
      }
      m.mesh.count = n; m.mesh.visible = n > 0; m.mesh.instanceMatrix.needsUpdate = true; if (m.mesh.instanceColor) m.mesh.instanceColor.needsUpdate = true;
    }
  }
}

/** Only big bursts lose particles; a flash or ring made of one or two keeps them. */
function thinned(b: Baked): Baked {
  const plan: any = b.plan; if (!plan) return b;
  return { ...b, plan: { ...plan, systems: plan.systems.map((s: any) => ({ ...s, descriptor: { ...s.descriptor, bursts: s.descriptor.bursts?.map((x: any) => x.count >= 16 ? { ...x, count: Math.ceil(x.count / 2) } : x) } })) } };
}

export class FxPlayer {
  readonly #scene: THREE.Scene; readonly #assets: any; readonly #quad = new THREE.PlaneGeometry(1, 1);
  readonly #baked = new Map<string, Baked>(); readonly #pool = new Map<string, Instance[]>(); readonly #lights: THREE.PointLight[] = [];
  lightScale = 1;
  /** Phones: half the sparks, and trails rebuilt every other frame. Set before add(). */
  light = false;
  constructor(scene: THREE.Scene, assets: any) {
    this.#scene = scene; this.#assets = assets;
    for (let i = 0; i < LIGHTS; i++) { const l = new THREE.PointLight(0xffffff, 0, 8, 2); scene.add(l); this.#lights.push(l); }
  }
  add(b: Baked): void { this.#baked.set(b.id, this.light ? thinned(b) : b); }
  has(id: string): boolean { return this.#baked.has(id); }
  /** Builds `count` instances ahead of time, so the first cast in a fight does not hitch. */
  prepare(id: string, count = 1): void { const list = this.#list(id); while (list.length < count) list.push(this.#create(id)); }
  #list(id: string): Instance[] { let l = this.#pool.get(id); if (!l) this.#pool.set(id, l = []); return l; }
  #create(id: string): Instance { const b = this.#baked.get(id); if (!b) throw new Error(`Unknown effect "${id}"`); const i = new Instance(b, this.#assets, this.#quad); this.#scene.add(i.group); return i; }

  play(id: string, o: PlayOptions): FxHandle {
    const list = this.#list(id);
    let inst = list.find(i => !i.alive);
    if (!inst) list.push(inst = this.#create(id));
    const it = inst;
    it.start(o);
    const serial = it.serial, mine = () => it.serial === serial && it.alive; // Instances are reused; an old handle must not touch the new play.
    return { id, get alive() { return mine(); }, stop: (f = 8) => { if (mine() && it.fadeLeft < 0) { it.fade = f; it.fadeLeft = f; } }, moveTo: (p, y) => { if (mine()) it.place(p, y); } };
  }
  stopAll(): void { for (const l of this.#pool.values()) for (const i of l) { i.alive = false; i.group.visible = false; for (const x of i.lights) x.intensity = 0; } }
  /** Every group visible once, so renderer.compile() sees all materials. */
  setAllVisible(on: boolean): void { for (const l of this.#pool.values()) for (const i of l) i.group.visible = on || i.alive; }

  /** `liveTicks` drives effects started with `live`, which keep moving while the fight is frozen. */
  update(ticks: number, camera: THREE.Camera, liveTicks = ticks): void {
    const lit: any[] = [];
    for (const l of this.#pool.values()) for (const i of l) if (i.alive) { i.advance(i.live ? liveTicks : ticks, camera, this.light); for (const x of i.lights) if (x.intensity > 0.01) lit.push(x); }
    lit.sort((a, b) => b.intensity - a.intensity);
    this.#lights.forEach((l, i) => { const x = lit[i]; l.intensity = x ? x.intensity * this.lightScale : 0; if (x) { l.position.copy(x.position); l.color.copy(x.color); l.distance = x.layer.range; } });
  }
}
