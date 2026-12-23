// Textures and meshes for the effect player, from the sprites tools/bake-fx.ts copied into fx/sprites.
// Same method names as VFX Studio's PreviewAssets, because its material builders call them.
import * as THREE from 'three';
import { createBuiltinMesh } from '../../vendor/vfx/render/builtinMeshes.ts';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const urls = import.meta.glob('../../fx/sprites/*.png', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

export class GameAssets {
  readonly #renderer: THREE.WebGLRenderer; readonly #loader: THREE.TextureLoader;
  readonly #tex = new Map<string, THREE.Texture>(); readonly #geo = new Map<string, THREE.BufferGeometry>(); #env: THREE.Texture | null = null;
  constructor(renderer: THREE.WebGLRenderer, manager: THREE.LoadingManager) { this.#renderer = renderer; this.#loader = new THREE.TextureLoader(manager); }
  sprite(file: string): THREE.Texture {
    let t = this.#tex.get(file);
    if (!t) {
      const url = urls[`../../fx/sprites/${file}`];
      if (!url) throw new Error(`Sprite ${file} is missing: run tools/bake-fx.ts`);
      t = this.#loader.load(url); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; this.#tex.set(file, t);
    }
    return t;
  }
  noise(): THREE.Texture { const key = 'noise'; let t = this.#tex.get(key); if (!t) { t = this.#loader.load(urls['../../fx/sprites/dissolve-noise.png']); t.wrapS = t.wrapT = THREE.RepeatWrapping; this.#tex.set(key, t); } return t; }
  mesh(layer: any): THREE.BufferGeometry {
    const key = `${layer.mesh}:${layer.pivot}`; let g = this.#geo.get(key);
    if (!g) { g = createBuiltinMesh(layer.mesh); if (layer.pivot === 'base') { g.computeBoundingBox(); g.translate(0, -g.boundingBox!.min.y, 0); } this.#geo.set(key, g); }
    return g;
  }
  environment(): THREE.Texture { if (!this.#env) { const p = new THREE.PMREMGenerator(this.#renderer), room = new RoomEnvironment(); this.#env = p.fromScene(room, 0.04).texture; room.dispose(); p.dispose(); } return this.#env; }
}
