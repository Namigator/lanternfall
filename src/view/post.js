// The picture pipeline the effects were authored for: half-float scene, bloom with VFX Studio's glow limit, then ACES.
// Interface: createPost(renderer, scene, camera) -> { render(), resize(w, h), bloom }.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export function createPost(renderer, scene, camera, samples = 4) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples })), bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.7, 0.45, 1), hp = bloom.materialHighPassFilter;
  // Without a limit, dozens of stacked additive sprites flood the whole frame with haze.
  hp.uniforms.uGlowLimit = { value: 3 };
  hp.fragmentShader = hp.fragmentShader.replace('uniform float smoothWidth;', 'uniform float smoothWidth;\nuniform float uGlowLimit;').replace('float v = luminance( texel.xyz );', '// One NaN pixel would be blurred over the whole frame.\nif ( any( isnan( texel ) ) || any( isinf( texel ) ) ) texel = vec4( 0.0 );\nfloat v = luminance( texel.xyz );\nif ( v > uGlowLimit ) { texel.rgb *= uGlowLimit / v; v = uGlowLimit; }');
  hp.needsUpdate = true;
  composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(new OutputPass());
  return { composer, bloom, render: () => composer.render(), resize(w, h) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); } };
}
