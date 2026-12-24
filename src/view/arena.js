// The ring: a stone dais on a mountain lake at dusk, under a cliff where thousands of lanterns pour down like a waterfall.
// Interface: buildArena(scene) -> { update(time), sun }. Everything is built here in code; nothing is loaded.
import * as THREE from 'three';
import { part, fuse, lathe, cyl, box, ball, ring, limb } from './build.js';
import { glowTexture } from './fighter.js';

const TAU = Math.PI * 2, R = 13.6;
const NOISE = 'float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h1(i), h1(i+vec2(1,0)), f.x), mix(h1(i+vec2(0,1)), h1(i+vec2(1,1)), f.x), f.y); } float fbm(vec2 p){ return n2(p)*0.5 + n2(p*2.03)*0.25 + n2(p*4.1)*0.125 + n2(p*8.2)*0.0625; }';
const SKY = `${NOISE} vec3 skyAt(vec3 d){ float y = clamp(d.y, 0.0, 1.0); vec3 c = mix(vec3(0.62,0.25,0.13), vec3(0.19,0.115,0.21), smoothstep(0.0,0.16,y)); c = mix(c, vec3(0.03,0.047,0.115), smoothstep(0.1,0.55,y)); float side = 0.5 + 0.5 * dot(normalize(d.xz + 1e-4), vec2(0.0, 1.0)); c *= 0.62 + 0.6 * side; float cl = fbm(vec2(atan(d.x, d.z) * 3.0, y * 16.0)); c += vec3(0.36,0.14,0.08) * smoothstep(0.42,0.72,cl) * smoothstep(0.34,0.02,y) * (0.35 + side); return c; }`;

function floorTexture() {
  const S = 2048, c = document.createElement('canvas'), h = document.createElement('canvas'); c.width = c.height = h.width = h.height = S; const g = c.getContext('2d'), m = S / 2; let seed = 7; const rnd = () => ((seed = Math.imul(seed, 48271) % 2147483647) & 0xffff) / 65535;
  g.fillStyle = '#454b5c'; g.fillRect(0, 0, S, S); g.translate(m, m);
  const u = m / R;
  // Rings of worn slabs, each one its own shade.
  const rings = [2.2, 3.7, 5.3, 7.0, 8.8, 10.6, 12.2, 13.6], n = [10, 16, 22, 28, 34, 40, 46];
  for (let r = 0; r < 7; r++) for (let i = 0; i < n[r]; i++) {
    const a0 = (i + (r % 2) * 0.5) / n[r] * TAU, a1 = a0 + TAU / n[r], v = 62 + rnd() * 26; g.fillStyle = `rgb(${v + 6},${v + 10},${v + 26})`;
    g.beginPath(); g.arc(0, 0, rings[r + 1] * u, a0, a1); g.arc(0, 0, rings[r] * u, a1, a0, true); g.closePath(); g.fill(); g.strokeStyle = '#23273a'; g.lineWidth = 5; g.stroke();
    g.strokeStyle = 'rgba(190,200,235,.12)'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, rings[r + 1] * u - 7, a0 + 0.01, a1 - 0.01); g.stroke();
  }
  for (let i = 0; i < 2600; i++) { const a = rnd() * TAU, r = Math.sqrt(rnd()) * m; g.fillStyle = `rgba(${rnd() > 0.5 ? '16,18,32' : '200,205,230'},${rnd() * 0.11})`; g.beginPath(); g.ellipse(Math.cos(a) * r, Math.sin(a) * r, 2 + rnd() * 16, 2 + rnd() * 7, rnd() * 3, 0, 7); g.fill(); }
  // Brass inlay: a lantern flower with eight flames, the ring's emblem.
  const brass = '#c99a48', petal = (r0, r1, w, col, line) => { for (let i = 0; i < 8; i++) { g.save(); g.rotate(i / 8 * TAU); g.beginPath(); g.moveTo(0, -r0 * u); g.bezierCurveTo(w * u, -(r0 + (r1 - r0) * 0.35) * u, w * 0.8 * u, -(r0 + (r1 - r0) * 0.6) * u, 0, -r1 * u); g.bezierCurveTo(-w * 0.5 * u, -(r0 + (r1 - r0) * 0.7) * u, -w * 1.1 * u, -(r0 + (r1 - r0) * 0.4) * u, 0, -r0 * u); if (col) { g.fillStyle = col; g.fill(); } if (line) { g.strokeStyle = line; g.lineWidth = 8; g.stroke(); } g.restore(); } };
  g.fillStyle = '#343a50'; g.beginPath(); g.arc(0, 0, 2.2 * u, 0, 7); g.fill(); petal(2.5, 5.0, 0.7, 'rgba(116,58,40,.85)', brass); petal(0.5, 2.0, 0.42, '#8f4a2c', brass);
  g.strokeStyle = brass; for (const [r, w] of [[2.2, 14], [5.3, 9], [12.2, 16], [12.5, 5]]) { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r * u, 0, 7); g.stroke(); }
  for (let i = 0; i < 32; i++) { g.save(); g.rotate(i / 32 * TAU); g.fillStyle = brass; g.beginPath(); g.moveTo(0, -11.95 * u); g.lineTo(0.13 * u, -11.7 * u); g.lineTo(0, -11.45 * u); g.lineTo(-0.13 * u, -11.7 * u); g.fill(); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t;
}

const stone = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05 });
/** Vertex colours with painted glow, for lanterns and lit windows. */
function litMaterial() {
  const m = stone();
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow;').replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, diffuseColor.rgb * 2.1, vGlow);\n#include <opaque_fragment>'); };
  return m;
}

/** Where the eight lantern posts stand, for cameras that must look past them. */
export const POSTS = Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) / 8 * TAU; return [Math.sin(a) * (R - 0.35), Math.cos(a) * (R - 0.35)]; });
export function buildArena(scene) {
  const time = { value: 0 }, group = new THREE.Group(); scene.add(group); scene.fog = new THREE.FogExp2('#2c2036', 0.0085);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uT: time }, vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: `varying vec3 vD; uniform float uT; ${SKY} void main(){ vec3 d = normalize(vD); vec3 c = skyAt(d); vec2 g = vec2(atan(d.x, d.z) * 90.0, d.y * 120.0); float s = h1(floor(g)); c += vec3(0.8,0.85,1.0) * step(0.9955, s) * smoothstep(0.5, 0.1, length(fract(g) - 0.5)) * smoothstep(0.15, 0.5, d.y) * (0.6 + 0.4 * sin(uT * 2.0 + s * 900.0)); vec3 md = normalize(vec3(-0.55, 0.42, -0.6)); float mo = dot(d, md); c += vec3(0.95,0.9,0.78) * smoothstep(0.9985, 0.999, mo) * (0.8 + 0.2 * fbm(d.xy * 60.0)) + vec3(0.2,0.2,0.3) * pow(max(mo, 0.0), 90.0); gl_FragColor = vec4(c, 1.0); }` })); sky.renderOrder = -10; group.add(sky);

  // Mountains: two rings of peaks, darker in front.
  for (const [rad, h, col, seed, base] of [[210, 62, '#33253f', 3, 0.34], [150, 34, '#1d1a30', 11, 0.2]]) {
    const n = 220, pos = [], idx = []; const f = a => { let v = 0, k = 1; for (const [q, w] of [[3, 0.5], [7, 0.3], [17, 0.14], [41, 0.07]]) { v += w * Math.abs(Math.sin(a * q + seed * k)); k += 1.7; } return base + v; };
    for (let i = 0; i <= n; i++) { const a = i / n * TAU, x = Math.sin(a) * rad, z = Math.cos(a) * rad; pos.push(x, -4, z, x, h * f(a) - 6, z); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); group.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, fog: false })));
  }

  const lake = new THREE.Mesh(new THREE.CircleGeometry(240, 64), new THREE.ShaderMaterial({ fog: false, uniforms: { uT: time }, vertexShader: 'varying vec3 vP; void main(){ vP = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP,1.0); }', fragmentShader: `varying vec3 vP; uniform float uT; ${SKY}
    void main(){ vec3 v = normalize(vP - cameraPosition); float d = length(vP.xz - cameraPosition.xz); vec2 p = vP.xz; float a = 0.16 / (1.0 + d * 0.012);
      vec2 w = vec2(fbm(p * 0.55 + uT * vec2(0.22, 0.1)) - fbm(p * 0.55 + vec2(9.0) - uT * vec2(0.12, 0.2)), fbm(p * 0.6 + vec2(4.0, 1.0) + uT * vec2(-0.1, 0.24)) - fbm(p * 0.6 - uT * 0.14)); vec3 n = normalize(vec3(w.x * a * 3.0, 1.0, w.y * a * 3.0)); vec3 r = reflect(v, n); r.y = abs(r.y);
      vec3 c = skyAt(r) * 0.62 + vec3(0.004, 0.012, 0.028);
      // Long warm streaks under the lantern cliff and the ring's own lamps.
      float fall = exp(-pow((r.x / max(r.z, 0.05)) * 3.1, 2.0)) * smoothstep(0.0, 0.3, r.z) * smoothstep(0.75, 0.05, r.y); c += vec3(1.25, 0.52, 0.16) * fall * (0.4 + 0.9 * n2(vec2(p.x * 2.2, p.y * 0.35 - uT * 0.6)));
      float edge = length(p) - ${R.toFixed(1)}; float ang = atan(p.x, p.y); c += vec3(1.0, 0.45, 0.15) * exp(-edge * 0.16) * pow(0.5 + 0.5 * cos(ang * 8.0 + w.x * 5.0), 6.0) * 0.8; c += vec3(0.5, 0.6, 0.8) * smoothstep(0.35, 0.0, edge + w.x * 0.8) * 0.18;
      gl_FragColor = vec4(mix(c, vec3(0.15, 0.085, 0.13), smoothstep(60.0, 220.0, d) * 0.75), 1.0); }` })); lake.rotation.x = -Math.PI / 2; lake.position.y = -1.7; group.add(lake);

  const top = new THREE.Mesh(new THREE.CircleGeometry(R, 96), new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.72, metalness: 0.08 })); top.rotation.x = -Math.PI / 2; top.receiveShadow = true; group.add(top);
  const parts = [part('#3a4056', lathe([[R - 1.2, -2.6], [R - 0.3, -1.5], [R - 0.3, -0.75], [R + 0.18, -0.55], [R + 0.18, -0.12], [R, -0.004]], 96)), part('#c99a48', ring(R + 0.19, 0.045, 128), { r: [Math.PI / 2, 0, 0], p: [0, -0.33, 0] })], paper = ['#ff9a3c', '#ff7a34', '#ffb54a'];
  const lantern = (x, y, z, s, c) => [part(c, lathe([[0.1, -0.3], [0.24, -0.2], [0.3, 0], [0.24, 0.2], [0.1, 0.3]], 16), { p: [x, y, z], s, glow: 0.92 }), [-0.3, 0.3].map(k => part('#3a2418', cyl(0.12, 0.12, 0.06, 12), { p: [x, y + k * s, z], s })), [-0.1, 0.1].map(k => part('#8a3a1c', ring(0.29, 0.012, 18), { p: [x, y + k * s, z], s, r: [Math.PI / 2, 0, 0] })), part('#c23b2a', cyl(0.012, 0.03, 0.28, 6), { p: [x, y - 0.46 * s, z], s })];
  const tops = [];
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) / 8 * TAU, x = Math.sin(a) * (R - 0.35), z = Math.cos(a) * (R - 0.35), arm = [Math.sin(a) * -0.95, Math.cos(a) * -0.95]; tops.push([x, 5.3, z]);
    parts.push(part('#4a5068', box(0.9, 0.5, 0.9, 0.06), { p: [x, 0.25, z], r: [0, a, 0] }), part('#5a2c20', cyl(0.13, 0.17, 5.2, 12), { p: [x, 2.9, z] }), part('#c99a48', cyl(0.2, 0.2, 0.14, 12), { p: [x, 0.62, z] }), part('#c99a48', ball(0.19), { p: [x, 5.6, z] }), part('#5a2c20', box(0.11, 0.13, 2.2, 0.03), { p: [x + arm[0] * 0.55, 5.1, z + arm[1] * 0.55], r: [0, a, 0] }), part('#2f2b33', cyl(0.012, 0.012, 0.5, 6), { p: [x + arm[0] * 1.45, 4.85, z + arm[1] * 1.45] }), lantern(x + arm[0] * 1.45, 4.15, z + arm[1] * 1.45, 1.55, paper[i % 3]));
  }
  for (let i = 0; i < 40; i++) { if (i % 5 === 2) continue; const a = (i + 0.5) / 40 * TAU, x = Math.sin(a) * (R - 0.25), z = Math.cos(a) * (R - 0.25); parts.push(part('#4a5068', cyl(0.1, 0.13, 0.62, 8), { p: [x, 0.31, z] }), part('#c99a48', ball(0.11, 10, 8), { p: [x, 0.66, z] })); }
  for (let i = 0; i < 8; i++) { const [x0, y0, z0] = tops[i], [x1, , z1] = tops[(i + 1) % 8]; let prev; for (let k = 0; k <= 12; k++) { const u = k / 12, p = [x0 + (x1 - x0) * u, y0 - 1.25 * Math.sin(u * Math.PI), z0 + (z1 - z0) * u]; if (prev) { const d = new THREE.Vector3(...p).sub(new THREE.Vector3(...prev)), q = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); parts.push(part('#2a2230', cyl(0.014, 0.014, d.length(), 5), { p: prev.map((v, j) => (v + p[j]) / 2), r: [q.x, q.y, q.z] })); } if (k % 2 && k) parts.push(lantern(p[0], p[1] - 0.3, p[2], 0.55, paper[(i + k) % 3])); prev = p; } }
  const ringMesh = new THREE.Mesh(fuse(parts), litMaterial()); ringMesh.castShadow = false; ringMesh.receiveShadow = true; group.add(ringMesh);

  // The cliff the lanterns fall from.
  const cliff = []; let s = 5; const rnd = () => ((s = Math.imul(s, 48271) % 2147483647) & 0xffff) / 65535;
  for (let i = 0; i < 46; i++) { const u = i / 45 * 2 - 1, h = 30 * (1 - Math.abs(u) ** 2.2 * 0.72) + rnd() * 7; cliff.push(part(['#241d33', '#2b2239', '#1e192c'][i % 3], new THREE.DodecahedronGeometry(1, 0), { p: [u * 46, h * 0.42 - 3, 72 + Math.abs(u) * 9 + rnd() * 5], s: [4 + rnd() * 3, h * 0.6, 5 + rnd() * 3], r: [0, rnd() * 3, 0] })); }
  for (const [x, h] of [[-9, 34], [9, 35]]) { cliff.push(part('#3a2230', cyl(1.1, 1.5, h, 10), { p: [x, h / 2 - 3, 64] })); for (let k = 0; k < 4; k++) cliff.push(part('#5a2c20', lathe([[3.4 - k * 0.3, 0], [2.2 - k * 0.2, 0.7], [0.4, 1.7]], 8), { p: [x, 9 + k * 7.2, 64] }), part('#ff9a3c', box(1.5, 1.2, 0.2, 0.05), { p: [x, 8 + k * 7.2, 62.6], glow: 0.8 })); }
  cliff.push(part('#5a2c20', box(24, 1.2, 1.6, 0.2), { p: [0, 29, 64] }), part('#6e3524', box(29, 0.8, 2.4, 0.2), { p: [0, 31.2, 64] }));
  group.add(new THREE.Mesh(fuse(cliff), litMaterial()));

  // Lantern sprites: the fall itself, sky lanterns rising around the ring, and lights drifting on the water.
  const count = 1500, ps = new Float32Array(count * 3), info = new Float32Array(count * 4), kinds = [[1100, 0], [230, 1], [170, 2]]; let at = 0;
  for (const [n, kind] of kinds) for (let i = 0; i < n; i++, at++) {
    const a = rnd() * TAU, rr = 24 + rnd() * 75; if (kind === 0) ps.set([(rnd() + rnd() + rnd() - 1.5) * 8.6, 0, 61 - rnd() * 3], at * 3); else ps.set([Math.sin(a) * rr, 0, Math.cos(a) * rr], at * 3);
    info.set([rnd(), kind, kind === 0 ? 0.55 + rnd() * 0.65 : 0.5 + rnd() * 0.7, rnd()], at * 4);
  }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(ps, 3)); lg.setAttribute('info', new THREE.BufferAttribute(info, 4));
  const pts = new THREE.Points(lg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: time, uTex: { value: glowTexture() }, uPx: { value: 900 } },
    vertexShader: 'attribute vec4 info; uniform float uT; uniform float uPx; varying float vA; varying float vH; void main(){ vec3 p = position; float t; vA = 1.0; if (info.y < 0.5) { t = fract(info.x + uT * (0.028 + 0.02 * info.w)); p.y = mix(30.0, -1.5, t * t * 0.45 + t * 0.55); p.x *= 0.75 + t * 0.5; p.x += sin(uT * 0.7 + info.w * 40.0) * 0.5; p.z -= t * t * 5.0; vA = smoothstep(0.0, 0.04, t) * smoothstep(1.0, 0.93, t); } else if (info.y < 1.5) { t = fract(info.x + uT * 0.011 * (0.6 + info.w)); p.y = -1.0 + t * 46.0; p.x += sin(uT * 0.25 + info.w * 30.0) * 2.5; p.z += cos(uT * 0.2 + info.x * 30.0) * 2.5; vA = smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.6, t); } else { p.y = -1.45; p.xz += vec2(sin(uT * 0.1 + info.x * 20.0), cos(uT * 0.13 + info.w * 20.0)) * 1.8; } vH = info.w; vA *= 0.8 + 0.2 * sin(uT * 5.0 + info.x * 90.0); vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = info.z * uPx * 1.35 / -mv.z; }',
    fragmentShader: 'uniform sampler2D uTex; varying float vA; varying float vH; void main(){ vec2 q = gl_PointCoord - 0.5; float halo = texture2D(uTex, gl_PointCoord).a * 0.42; float body = smoothstep(0.17, 0.12, length(q * vec2(1.25, 1.0))); vec3 c = mix(vec3(1.0, 0.36, 0.09), vec3(1.0, 0.66, 0.24), vH); gl_FragColor = vec4(c * (halo + body * 1.7), vA); }' })); pts.frustumCulled = false; group.add(pts);

  // Boats full of spectators.
  const boats = [], crowd = []; for (let i = 0; i < 16; i++) { const a = (i + 0.3 + rnd() * 0.4) / 16 * TAU, d = 21 + rnd() * 7, x = Math.sin(a) * d, z = Math.cos(a) * d, m = new THREE.Matrix4().makeRotationY(a + Math.PI / 2 + (rnd() - 0.5) * 0.5).setPosition(x, -1.55, z); const b = [part('#3a2026', lathe([[0.001, -0.35], [0.5, -0.3], [0.85, 0.05], [0.95, 0.38], [0.85, 0.38], [0.75, 0.1]], 18), { s: [2.9, 1, 1] }), part('#6e3524', cyl(0.05, 0.05, 2.3, 6), { p: [2.2, 1.2, 0] }), lantern(2.2, 2.2, 0, 1.0, paper[i % 3])]; boats.push(b.flat(Infinity).map(g => g.applyMatrix4(m))); for (let k = 0; k < 6; k++) crowd.push([[limb(0.2, 0.26, 0.55), ball(0.15, 10, 8)].map((g, j) => part(['#4a3040', '#2e3a58', '#5a3a34', '#34504e'][(i + k) % 4], g, { p: [-1.8 + k * 0.65, j ? 1.14 : 0.86, (k % 2 - 0.5) * 0.55] }).applyMatrix4(m))]); }
  const fleet = new THREE.Mesh(fuse([boats, crowd]), litMaterial()); group.add(fleet);

  scene.add(new THREE.HemisphereLight('#a9b4ee', '#6a4032', 1.15));
  const sun = new THREE.DirectionalLight('#ffd0a0', 2.3); sun.position.set(7, 15, 14); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 2, far: 45 }); scene.add(sun, sun.target);
  const moon = new THREE.DirectionalLight('#8fa8ff', 1.0); moon.position.set(-9, 8, -11); scene.add(moon);
  return { sun, pts, update(t) { time.value = t; fleet.position.y = Math.sin(t * 0.8) * 0.05; }, focus(x, z) { sun.position.set(x + 7, 15, z + 14); sun.target.position.set(x, 0, z); } };
}
