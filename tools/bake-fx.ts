// Builds every effect in fx/spec.mjs with VFX Studio's own components and compilers.
// Usage: node --experimental-strip-types games/lanternfall/tools/bake-fx.ts [id ...]
// Out: fx/docs/<id>.vfx.json (opens in the editor), fx/baked/<id>.json (compiled particle plan + per-tick ribbons)
// and the sprite sheets they use in fx/sprites.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FX } from '../fx/spec.mjs';
import { createBlankDocument } from '../../../src/graph/fixtures.ts';
import { COMPONENT_TEMPLATES, insertComponent } from '../../../src/graph/components.ts';
import { compileParticlePreview } from '../../../src/graph/toParticles.ts';
import { compilePathPreview } from '../../../src/graph/toPaths.ts';
import { choosePreviewMode } from '../../../src/render/previewMode.ts';
import { grownDuration } from '../../../src/graph/truncation.ts';
import { hueShiftToward } from '../../../src/graph/recolor.ts';
import { ParticleSimulation } from '../../../src/runtime/particles.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
for (const d of ['fx/docs', 'fx/baked', 'fx/sprites']) mkdirSync(resolve(root, d), { recursive: true });
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const wanted = process.argv.slice(2);
const channels = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
/** `hex` with the hue of `to`; brightness stays and saturation is capped at the target's, so white cores stay white. */
function tinted(hex: string, to: string): string {
  const c = channels(hex), t = channels(to), v = Math.max(...c), sat = v ? (v - Math.min(...c)) / v : 0, tv = Math.max(...t), tl = Math.min(...t), cap = Math.min(sat, (tv - tl) / tv);
  return '#' + t.map(x => Math.round(v * (1 - cap * (1 - (x - tl) / (tv - tl))) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
}

for (const [id, spec] of Object.entries(FX) as [string, any][]) {
  if (wanted.length && !wanted.includes(id)) continue;
  const t0 = performance.now();
  let { doc } = insertComponent({ ...createBlankDocument(`lanternfall-${id}`, `Lanternfall: ${id}`) }, spec.component, undefined, { group: true });
  doc.anchors = doc.anchors.map((a: any) => a.id === 'source' ? { ...a, position: spec.from } : a.id === 'target' ? { ...a, position: spec.to } : a);
  const settings = Object.entries(spec.knobs).map(([k, v]) => [spec.component, k, v] as [string, string, any]);
  const late: [string, number][] = [];
  for (const more of spec.with ?? []) {
    const r = insertComponent(doc, more.component, undefined, { group: true }); doc = r.doc; settings.push(...Object.entries(more.knobs ?? {}).map(([k, v]) => [r.prefix, k, v] as [string, string, any]));
    if (more.delay) late.push([`${r.prefix}-`, more.delay]);
    doc.durationTicks = Math.max(doc.durationTicks, (COMPONENT_TEMPLATES.find(c => c.id === more.component)?.durationTicks ?? 0) + (more.delay ?? 0));
  }
  for (const [owner, knob, value] of settings) {
    const c: any = doc.controls.find((x: any) => x.id === `ctl-${owner}-${knob}`);
    if (!c) throw new Error(`${id}: no knob "${knob}". Has: ${doc.controls.map((x: any) => x.id).join(', ')}`);
    const before = structuredClone(doc);
    c.value = typeof value === 'string' ? (c.swatch ? hueShiftToward({ srgb: c.swatch, alpha: 1 }, { srgb: value, alpha: 1 }) : { srgb: value, alpha: 1 }) : value;
    const grow = grownDuration(before, doc);
    if (grow !== undefined) doc.durationTicks = grow;
  }
  writeFileSync(resolve(root, `fx/docs/${id}.vfx.json`), JSON.stringify(doc, null, 1));

  const { mode } = choosePreviewMode(doc);
  const keep = (l: any) => !spec.drop?.test(l.nodeId);
  let plan: any = null;
  if (mode !== 'paths') {
    const r = compileParticlePreview(doc, { audioHandled: true, ribbonsHandled: true });
    if (!r.ok) throw new Error(`${id}: ${r.errors.map(e => e.message).join(' | ')}`);
    plan = { ...r.value, followers: undefined };
    // `delay`: an added layer starts later. Its bursts are absolute ticks once compiled, whatever scheduled them.
    for (const [prefix, wait] of late) plan.systems = plan.systems.map((s: any) => s.id.startsWith(prefix) ? { ...s, descriptor: { ...s.descriptor, bursts: s.descriptor.bursts.map((b: any) => ({ ...b, tick: b.tick + wait })) } } : s);
    for (const k of ['layers', 'trails', 'meshes', 'lights']) plan[k] = (plan[k] ?? []).filter(keep);
  }
  const ticks = Math.min(spec.cut ?? Infinity, doc.durationTicks);
  let ribbons: any[] = [];
  if (mode !== 'points') {
    for (let t = 0; t <= ticks; t++) {
      const r = compilePathPreview(doc, t, { audioHandled: true, particlesHandled: true } as any);
      if (!r.ok) throw new Error(`${id} @${t}: ${r.errors.map(e => e.message).join(' | ')}`);
      const layers = r.value.layers.filter(keep);
      if (!ribbons.length) ribbons = layers.map(({ paths, active, window, ...style }: any) => ({ ...style, keys: [], frames: [] }));
      layers.forEach((l, i) => {
        const out = ribbons[i];
        // Colour and opacity can be keyed over the effect, so they are stored per frame next to the points.
        const paths = l.active ? l.paths.map(p => [r3(p.widthScale), r3(p.opacityScale), p.tint?.map(r3) ?? 0, p.points.flat().map(r3)]) : [];
        const text = JSON.stringify([l.width, paths]);
        if (out.last !== text) { out.keys.push(t); out.frames.push([r3(l.width), paths]); out.last = text; }
      });
    }
    ribbons.forEach(r => { delete r.last; });
  }
  let peak = 0; const pools: Record<string, number> = {};
  for (const s of plan?.systems ?? []) {
    const c = ParticleSimulation.create(s.descriptor, { maxLiveParticles: 30000 });
    if (!c.ok) throw new Error(`${id}: ${c.errors[0].message}`);
    let m = c.value.liveCount;
    for (let t = 0; t < Math.min(ticks, s.descriptor.durationTicks); t++) { const r = c.value.step(); if (!r.ok) throw new Error(`${id}: ${r.errors[0].message}`); m = Math.max(m, c.value.liveCount); }
    pools[s.id] = m; peak += m;
  }
  const raw = JSON.stringify({ id, ticks, pools, plan, ribbons }), text = spec.tint ? raw.replace(/"(#[0-9a-fA-F]{6})"/g, (_m, h) => `"${tinted(h, spec.tint)}"`) : raw;
  writeFileSync(resolve(root, `fx/baked/${id}.json`), text);
  console.log(`${id.padEnd(12)} ${mode.padEnd(6)} ticks ${String(ticks).padStart(3)}  peak ${String(peak).padStart(4)}  layers ${plan?.layers.length ?? 0}+${plan?.trails.length ?? 0}t+${plan?.meshes.length ?? 0}m+${ribbons.length}r  ${(text.length / 1024).toFixed(0)} KB  ${(performance.now() - t0).toFixed(0)} ms`);
}

const files = new Set(['dissolve-noise.png']);
for (const f of readdirSync(resolve(root, 'fx/baked'))) for (const m of readFileSync(resolve(root, 'fx/baked', f), 'utf8').matchAll(/"file":"([^"]+)"/g)) files.add(m[1]);
for (const f of files) { const to = resolve(root, 'fx/sprites', f); if (!existsSync(to)) copyFileSync(resolve(root, '../../assets/sprites', f), to); }
console.log(`${files.size} sprites in use`);
