// The camera for replays and videos: from the side, holding both fighters, turning calmly as they circle. Interface: new Broadcast() · reset() · update(a, b, dt, aspect) -> {pos, look, fov}.
import * as THREE from 'three';

const EDGE = 11.6; // Past this the lantern posts stand between the camera and the fight.
export class Broadcast {
  reset() { this.angle = null; }
  update(a, b, dt, aspect) {
    const tall = aspect < 1, mid = new THREE.Vector3((a.x + b.x) / 2, 0, (a.z + b.z) / 2), gap = Math.hypot(a.x - b.x, a.z - b.z), line = Math.atan2(b.x - a.x, b.z - a.z);
    // On a tall picture there is no room side by side, so it looks along the fight instead of across it.
    const base = line + (tall ? 0.45 : Math.PI / 2), turn = d => Math.atan2(Math.sin(d), Math.cos(d)), far = tall ? 5.6 + gap * 0.62 : 3.9 + gap * 0.74;
    if (this.angle == null) { this.angle = base + Math.PI; /* The first player starts on the left, under their own health bar. */ this.mid = mid.clone(); this.far = far; }
    // Fighters that swap sides must not spin the camera: it heads for whichever side is nearer.
    let d = turn(base - this.angle); if (Math.abs(d) > Math.PI / 2) d = turn(d + Math.PI);
    if (gap > 1.2) this.angle += d * (1 - Math.exp(-dt * 1.1)); this.mid.lerp(mid, 1 - Math.exp(-dt * 5)); this.far += (far - this.far) * (1 - Math.exp(-dt * (far > this.far ? 4 : 1.4)));
    const pos = new THREE.Vector3(this.mid.x + Math.sin(this.angle) * this.far, 1.7 + this.far * (tall ? 0.3 : 0.13), this.mid.z + Math.cos(this.angle) * this.far), r = Math.hypot(pos.x, pos.z);
    if (r > EDGE) { pos.x *= EDGE / r; pos.z *= EDGE / r; pos.y += (r - EDGE) * 0.7; }
    return { pos, look: this.mid.clone().setY(1.0), fov: 44 + Math.min(14, Math.max(0, r - EDGE) * 4) };
  }
}
