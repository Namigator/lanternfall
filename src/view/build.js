// Geometry kit for the hand-built models: primitives with a colour baked into their vertices, merged into one mesh per
// bone, plus the toon and outline materials. Interface: part(color, geometry, {p, r, s}) · fuse(parts) · meshOf(parts).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const V = THREE.Vector3;

export function part(color, geometry, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], glow = 0 } = {}) {
  let g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  const sc = typeof s === 'number' ? [s, s, s] : s;
  g.applyMatrix4(new THREE.Matrix4().compose(new V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new V(...sc)));
  if (sc[0] * sc[1] * sc[2] < 0) { // Mirrored parts turn inside out: flip each triangle back.
    const a = g.attributes.position.array, n = g.attributes.normal.array;
    for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) for (const arr of [a, n]) { const t = arr[i + 3 + k]; arr[i + 3 + k] = arr[i + 6 + k]; arr[i + 6 + k] = t; }
  }
  const c = new THREE.Color(color), n = g.attributes.position.count, col = new Float32Array(n * 3), gl = new Float32Array(n).fill(glow);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('glow', new THREE.BufferAttribute(gl, 1));
  return g;
}

/** Merges parts and adds position-averaged normals, so the outline shell has no gaps at hard edges. */
export function fuse(parts) {
  const g = mergeGeometries(parts.flat(Infinity).filter(Boolean)), pos = g.attributes.position, nor = g.attributes.normal, sum = new Map(), key = i => `${Math.round(pos.getX(i) * 2000)},${Math.round(pos.getY(i) * 2000)},${Math.round(pos.getZ(i) * 2000)}`;
  for (let i = 0; i < pos.count; i++) { const k = key(i), v = sum.get(k) ?? [0, 0, 0]; v[0] += nor.getX(i); v[1] += nor.getY(i); v[2] += nor.getZ(i); sum.set(k, v); }
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) { const v = sum.get(key(i)), l = Math.hypot(...v) || 1; out.set([v[0] / l, v[1] / l, v[2] / l], i * 3); }
  g.setAttribute('shell', new THREE.BufferAttribute(out, 3));
  return g;
}

export const lathe = (profile, seg = 20) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0001), y)), seg);
/** Tapered limb hanging from its joint along -Y, rounded at both ends. */
export function limb(r0, r1, len, bulge = 0) {
  const pts = [];
  for (let i = 0; i <= 4; i++) { const a = (i / 4) * Math.PI / 2; pts.push([r1 * Math.sin(a), -len - r1 * Math.cos(a) * 0.8]); }
  for (let i = 1; i < 6; i++) { const u = i / 6; pts.push([r1 + (r0 - r1) * u + bulge * Math.sin(u * Math.PI), -len + len * u]); }
  for (let i = 0; i <= 4; i++) { const a = (i / 4) * Math.PI / 2; pts.push([r0 * Math.cos(a), r0 * Math.sin(a) * 0.8]); }
  return lathe(pts, 14);
}
export const ball = (r, w = 18, h = 14) => new THREE.SphereGeometry(r, w, h);
export const box = (x, y, z, r = 0.02) => new RoundedBoxGeometry(x, y, z, 2, Math.min(r, x / 2.1, y / 2.1, z / 2.1));
export const ring = (r, tube, seg = 28, arc = Math.PI * 2) => new THREE.TorusGeometry(r, tube, 8, seg, arc);
export const cyl = (a, b, h, seg = 16) => new THREE.CylinderGeometry(a, b, h, seg);
/** Flat plate from a 2D outline, e.g. blades. Points are [x, y] in meters. */
export function plate(points, depth, bevel = 0.012, curved = false) {
  const s = new THREE.Shape();
  if (curved) { s.moveTo(...points[0]); s.splineThru([...points.slice(1), points[0]].map(p => new THREE.Vector2(...p))); }
  else points.forEach((p, i) => (i ? s.lineTo(...p) : s.moveTo(...p)));
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 10 }).translate(0, 0, -depth / 2);
}
/** A lock of hair, ribbon or horn: an oval cross-section swept through points and tapered by `radius(u)`. */
export function lock(points, radius, flat = 0.5, seg = 12, sides = 8) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new V(...p))), frames = curve.computeFrenetFrames(seg), pos = [], idx = [], rad = typeof radius === 'function' ? radius : u => radius * (1 - u ** 1.6) + 0.002;
  for (let i = 0; i <= seg; i++) { const c = curve.getPointAt(i / seg), r = rad(i / seg); for (let k = 0; k < sides; k++) { const a = (k / sides) * Math.PI * 2, v = c.clone().addScaledVector(frames.normals[i], Math.cos(a) * r).addScaledVector(frames.binormals[i], Math.sin(a) * r * flat); pos.push(v.x, v.y, v.z); } }
  for (let i = 0; i < seg; i++) for (let k = 0; k < sides; k++) { const a = i * sides + k, b = i * sides + (k + 1) % sides, c = a + sides, d = b + sides; idx.push(a, b, c, b, d, c); }
  for (let k = 1; k < sides - 1; k++) { idx.push(0, k + 1, k); const e = seg * sides; idx.push(e, e + k, e + k + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

const ramp = (() => { const t = new THREE.DataTexture(new Uint8Array([92, 150, 214, 255]), 4, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();

/** Toon material: vertex colours, painted glow, a rim light and a flash the game drives when the fighter is hit. */
export function toonMaterial({ rim = '#9fb8ff', side = THREE.FrontSide, map = null, transparent = false } = {}) {
  const u = { uRimC: { value: new THREE.Color(rim) }, uFlash: { value: 0 }, uFlashC: { value: new THREE.Color('#ffffff') }, uGlow: { value: 1 }, uFade: { value: 1 } };
  const m = new THREE.MeshToonMaterial({ vertexColors: !map, gradientMap: ramp, side, map, transparent });
  m.userData.u = u;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${map ? '' : 'attribute float glow;'}\nvarying float vGlow;`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvGlow = ${map ? '0.0' : 'glow'};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow;\nuniform vec3 uRimC; uniform vec3 uFlashC; uniform float uFlash; uniform float uGlow; uniform float uFade;')
      .replace('#include <opaque_fragment>', `
      float rimN = 1.0 - max(dot(normalize(normal), normalize(vViewPosition)), 0.0);
      outgoingLight += uRimC * smoothstep(0.62, 0.8, rimN) * 0.32 * (0.4 + 0.6 * max(normal.y, 0.0));
      outgoingLight = mix(outgoingLight, diffuseColor.rgb * (1.0 + 2.6 * uGlow), clamp(vGlow, 0.0, 1.0));
      outgoingLight = mix(outgoingLight, uFlashC * 1.6, uFlash);
      // Screen-door fade: no sorting problems while a fighter turns into moths.
      if (uFade < 0.99 && fract(sin(dot(floor(gl_FragCoord.xy / 2.0), vec2(12.9898, 78.233))) * 43758.5453) > uFade) discard;
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `toon${map ? 1 : 0}`;
  return m;
}
export function outlineMaterial(color = '#140d1c', width = 0.0125) {
  const u = { uW: { value: width }, uC: { value: new THREE.Color(color) }, uFade: { value: 1 } };
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: u,
    vertexShader: 'attribute vec3 shell; uniform float uW; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * shell); mv.xyz += n * uW * clamp(-mv.z / 4.5, 0.55, 2.2); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 uC; uniform float uFade; void main(){ if (uFade < 0.99 && fract(sin(dot(floor(gl_FragCoord.xy / 2.0), vec2(12.9898, 78.233))) * 43758.5453) > uFade) discard; gl_FragColor = vec4(uC, 1.0);\n#include <colorspace_fragment>\n}' });
  m.userData.u = u; return m;
}
/** One bone's mesh with its outline shell as a child. */
export function meshOf(parts, mat, outline) {
  const g = fuse(parts), m = new THREE.Mesh(g, mat); m.castShadow = true;
  if (outline) m.add(new THREE.Mesh(g, outline));
  return m;
}
