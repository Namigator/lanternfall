// Keyboard, mouse and gamepad to one input number: button bits plus where the player looks.
// Interface: new Input(element) · read() -> input · update(dt) · aim {yaw, pitch} · lookAt(yaw, now) · lock() / unlock() · speed · enabled · onEscape · onUnlock · onFind.
// For on-screen controls: press(bit) · lift(bit) · turn(dx, dy) · steer(angle or null) runs that way as seen on screen · face(yaw) · view, the yaw of the phone camera · release().
import { BTN, aimBits } from '../sim/sim.js';
import { device } from '../ui/device.js';

const KEYS = {
  KeyW: BTN.FWD, ArrowUp: BTN.FWD, KeyS: BTN.BACK, ArrowDown: BTN.BACK, KeyA: BTN.LEFT, ArrowLeft: BTN.LEFT, KeyD: BTN.RIGHT, ArrowRight: BTN.RIGHT,
  KeyJ: BTN.LIGHT, KeyK: BTN.GUARD, ShiftLeft: BTN.GUARD, ShiftRight: BTN.GUARD, Space: BTN.DODGE, KeyQ: BTN.Q, KeyE: BTN.E, KeyR: BTN.R, KeyF: BTN.ULT,
};
const PAD = [BTN.DODGE, BTN.R, BTN.LIGHT, BTN.E, BTN.Q, BTN.GUARD, BTN.Q, BTN.ULT]; // A B X Y LB RB LT RT

export class Input {
  constructor(el) {
    this.down = 0; this.tapped = 0; this.stick = 0; this.view = 0; this.enabled = false; this.onEscape = this.onUnlock = this.onFind = () => {};
    this.el = el; this.aim = { yaw: 0, pitch: 0.2 }; this.goal = null; this.speed = 1; this.unlockedAt = 0;
    const press = b => this.press(b), lift = b => this.lift(b);
    addEventListener('keydown', e => {
      // Leaving mouse capture already opened the menu; some browsers send the key as well.
      if (e.code === 'Escape') return performance.now() - this.unlockedAt > 250 ? this.onEscape() : undefined;
      if (e.code === 'Tab' && this.enabled) { e.preventDefault(); return this.onFind(); }
      const b = KEYS[e.code];
      if (!b || !this.enabled || e.ctrlKey || e.metaKey) return;
      e.preventDefault(); if (!e.repeat) press(b);
    });
    addEventListener('keyup', e => { if (KEYS[e.code]) lift(KEYS[e.code]); });
    addEventListener('mousemove', e => { if (!this.enabled || device.touch) return;
      // Windows browsers now and then report one huge false step while the mouse is captured, which would swing the camera.
      const d = Math.hypot(e.movementX, e.movementY), odd = d > 200 && d > 8 * (this.lastMove ?? 0) + 60; this.lastMove = odd ? 0 : d; if (!odd) this.turn(e.movementX * 0.0024, e.movementY * 0.0019); });
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) return; this.unlockedAt = performance.now(); if (this.enabled) this.onUnlock(); });
    el.addEventListener('mousedown', e => { if (!this.enabled || device.touch) return; this.lock(); if (e.button === 1) { e.preventDefault(); this.onFind(); } press(e.button === 2 ? BTN.GUARD : e.button === 0 ? BTN.LIGHT : 0); });
    addEventListener('mouseup', e => lift(e.button === 2 ? BTN.GUARD : e.button === 0 ? BTN.LIGHT : 0));
    addEventListener('contextmenu', e => { if (this.enabled) e.preventDefault(); });
    addEventListener('blur', () => { this.down = 0; }); // A key released while another window has focus never sends keyup.
  }
  press(b) { this.down |= b; this.tapped |= b; }
  lift(b) { this.down &= ~b; }
  release() { this.down = this.tapped = this.stick = 0; }
  /** Phones: the camera keeps its own direction, and the fighter runs and looks where the stick points. Angle is clockwise from up. */
  steer(angle) { this.stick = angle === null ? 0 : BTN.FWD; if (angle !== null) this.face(this.view - angle); }
  face(yaw) { this.aim.yaw = yaw; this.goal = null; }
  /** Hides the pointer and lets the mouse turn the camera without end. Browsers allow it only after a click. */
  lock() { if (!device.touch && document.pointerLockElement !== this.el) try { this.el.requestPointerLock()?.catch?.(() => {}); } catch {} }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  turn(x, y) { if (!x && !y) return; this.goal = null; this.aim.yaw -= x * this.speed; this.aim.pitch = Math.min(0.95, Math.max(-0.3, this.aim.pitch + y * this.speed)); }
  lookAt(yaw, now = false) { if (now) { this.aim.yaw = this.view = yaw; this.aim.pitch = 0.2; this.goal = null; } else this.goal = yaw; }
  update(dt) {
    if (this.goal !== null) { const d = Math.atan2(Math.sin(this.goal - this.aim.yaw), Math.cos(this.goal - this.aim.yaw)); this.aim.yaw += d * (1 - Math.exp(-dt * 13)); if (Math.abs(d) < 0.02) this.goal = null; }
    if (this.enabled) for (const p of navigator.getGamepads?.() ?? []) if (p) { const c = v => Math.abs(v ?? 0) > 0.15 ? v : 0; this.turn(c(p.axes[2]) * dt * 3.4, c(p.axes[3]) * dt * 2); }
  }
  #pad() {
    let bits = 0;
    for (const p of navigator.getGamepads?.() ?? []) {
      if (!p) continue;
      const [x, y] = p.axes;
      if (y < -0.4) bits |= BTN.FWD; if (y > 0.4) bits |= BTN.BACK; if (x < -0.4) bits |= BTN.LEFT; if (x > 0.4) bits |= BTN.RIGHT;
      PAD.forEach((b, i) => { if (p.buttons[i]?.pressed) bits |= b; });
    }
    return bits;
  }
  /** A tap shorter than one tick still counts for one tick. */
  read() { const b = this.enabled ? this.down | this.tapped | this.stick | this.#pad() : 0; this.tapped = 0; return b | aimBits(Math.sin(this.aim.yaw), Math.cos(this.aim.yaw)); }
}
