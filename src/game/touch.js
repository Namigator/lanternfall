// On-screen controls: a stick that appears under the left thumb, looking by dragging the right side, and buttons.
// Interface: new Touch(root, input) · show(on) · onPause. Buttons are any element with data-key, including the HUD's abilities.
import { BTN } from '../sim/sim.js';
import { device, setTouch } from '../ui/device.js';
import { ICONS } from '../ui/icons.js';

const BITS = { light: BTN.LIGHT, guard: BTN.GUARD, dodge: BTN.DODGE, q: BTN.Q, e: BTN.E, r: BTN.R, f: BTN.ULT };
const NAMES = { light: 'Attack', guard: 'Guard', dodge: 'Dodge', find: 'Turn to opponent' };
const LEFT = 0.42, DEAD = 0.26, LOOK_X = 0.0062, LOOK_Y = 0.0042, SLOP = 7;
// Eight directions, clockwise from straight ahead.
const WAYS = [BTN.FWD, BTN.FWD | BTN.RIGHT, BTN.RIGHT, BTN.BACK | BTN.RIGHT, BTN.BACK, BTN.BACK | BTN.LEFT, BTN.LEFT, BTN.FWD | BTN.LEFT];

export class Touch {
  constructor(root, input) {
    this.input = input; this.fingers = new Map(); this.onPause = () => {};
    this.box = document.createElement('div'); this.box.className = 'pads'; this.box.hidden = true;
    this.box.innerHTML = `<div class="stick"><i></i></div><button class="pause" data-key="pause" aria-label="Menu">${ICONS.pause}</button>${Object.entries(NAMES).map(([k, n]) => `<div class="tb b-${k}" data-key="${k}" role="button" aria-label="${n}"><div class="face">${ICONS[k]}</div></div>`).join('')}`;
    root.append(this.box); this.stick = this.box.querySelector('.stick'); this.knob = this.stick.firstChild;
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch' !== device.touch && e.pointerType !== 'pen') setTouch(!device.touch); this.#down(e); });
    addEventListener('pointermove', e => this.#move(e)); for (const k of ['pointerup', 'pointercancel']) addEventListener(k, e => this.#up(e));
    // Stops page zoom, the long-press menu and the click a browser makes up after a tap, which could land on a menu that has just opened.
    addEventListener('touchstart', e => { if ((this.#live() || e.target.closest?.('[data-key]')) && e.cancelable) e.preventDefault(); }, { passive: false });
  }
  #live() { return device.touch && this.input.enabled; }
  show(on) { this.box.hidden = !on; if (!on) this.#clear(); }
  #clear() { for (const f of this.fingers.values()) f.el?.classList.remove('held'); this.fingers.clear(); this.input.release(); this.#rest(); }
  #rest() { this.input.stick = 0; this.stick.classList.remove('on'); this.stick.style.left = this.stick.style.top = ''; this.knob.style.translate = ''; }

  #down(e) {
    if (e.pointerType === 'mouse' || !this.#live()) return;
    const el = e.target.closest?.('[data-key]'), f = { x: e.clientX, y: e.clientY };
    if (el) {
      const key = el.dataset.key;
      if (key === 'pause') return this.onPause();
      if (key === 'find') this.input.onFind(); else this.input.press(f.bit = BITS[key]);
      Object.assign(f, { kind: 'look', el, still: true }); el.classList.add('held');
    } else if (e.clientX < innerWidth * LEFT && ![...this.fingers.values()].some(o => o.kind === 'stick')) {
      f.kind = 'stick'; f.reach = this.stick.offsetWidth * 0.38; const pad = this.stick.offsetWidth / 2;
      f.x = Math.max(pad, f.x); f.y = Math.min(innerHeight - pad, f.y);
      this.stick.classList.add('on'); this.stick.style.left = `${f.x}px`; this.stick.style.top = `${f.y}px`;
    } else f.kind = 'look';
    this.fingers.set(e.pointerId, f);
  }
  #move(e) {
    const f = this.fingers.get(e.pointerId); if (!f) return;
    const dx = e.clientX - f.x, dy = e.clientY - f.y;
    if (f.kind === 'stick') {
      const d = Math.hypot(dx, dy), k = Math.min(1, f.reach / (d || 1));
      this.knob.style.translate = `${dx * k}px ${dy * k}px`;
      this.input.stick = d < f.reach * DEAD ? 0 : WAYS[(Math.round(Math.atan2(dx, -dy) / Math.PI * 4) + 8) % 8]; return;
    }
    // A thumb resting on a button wobbles; only a real drag from it turns the view.
    if (f.still) { if (Math.hypot(dx, dy) < SLOP) return; f.still = false; }
    this.input.turn(dx * LOOK_X, dy * LOOK_Y); f.x = e.clientX; f.y = e.clientY;
  }
  #up(e) {
    const f = this.fingers.get(e.pointerId); if (!f) return;
    this.fingers.delete(e.pointerId); f.el?.classList.remove('held');
    if (f.kind === 'stick') this.#rest(); else if (f.bit) this.input.lift(f.bit);
  }
}
