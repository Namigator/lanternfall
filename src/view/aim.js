// The arrow on the floor that shows where a held skill will go. Interface: new AimArrow(scene) · update(pos, yaw or null, length, color).
import * as THREE from 'three';

export class AimArrow {
  constructor(scene) {
    this.mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false }); this.group = new THREE.Group(); this.group.visible = false; scene.add(this.group);
    const flat = g => g.rotateX(-Math.PI / 2), add = g => { const m = new THREE.Mesh(g, this.mat); m.renderOrder = 3; this.group.add(m); return m; };
    add(flat(new THREE.RingGeometry(0.62, 0.7, 40)));
    this.shaft = add(flat(new THREE.PlaneGeometry(0.42, 1)).translate(0, 0, 0.5));
    const tip = new THREE.BufferGeometry(); tip.setAttribute('position', new THREE.Float32BufferAttribute([-0.55, 0, 0, 0.55, 0, 0, 0, 0, 0.95], 3)); tip.setIndex([0, 2, 1]); this.tip = add(tip);
  }
  update(pos, yaw, length, color) {
    this.group.visible = yaw !== null; if (yaw === null) return;
    this.group.position.set(pos.x, 0.06, pos.z); this.group.rotation.y = yaw; this.mat.color.set(color).lerp(new THREE.Color('#fff'), 0.25);
    this.shaft.position.z = 0.8; this.shaft.scale.z = Math.max(0.2, length - 1.75); this.tip.position.z = 0.8 + this.shaft.scale.z;
  }
}
