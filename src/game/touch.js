// On-screen controls laid out like phone arena games: stick under the left thumb, a big attack button with the skills round it, guard and dodge beside them.
// Interface: new Touch(root) · show(on) · view, the camera's yaw · read(fight) -> input for one tick (fight: see thumbs.js) · aiming {key, yaw or null} while a skill is held · onPause.
// Tap a skill: it goes at the opponent. Hold and drag: it goes where you point when you let go, or nowhere if you let go on the cross. Buttons are any element with data-key, including the HUD's skills.
import { BTN } from '../sim/sim.js';
import { device } from '../ui/device.js';
import { ICONS } from '../ui/icons.js';
import { Thumbs } from './thumbs.js';

const SKILLS = { q: BTN.Q, e: BTN.E, r: BTN.R, f: BTN.ULT }, NAMES = { light: 'Attack', guard: 'Guard', dodge: 'Dodge' };
const LEFT = 0.45, DEAD = 0.18, DRAG = 0.3;

export class Touch {
  constructor(root) {
    this.fingers = new Map(); this.thumbs = new Thumbs(); this.view = 0; this.stickYaw = null; this.aiming = null; this.onPause = () => {};
    this.box = document.createElement('div'); this.box.className = 'pads'; this.box.hidden = true;
    this.box.innerHTML = `<div class="stick"><i></i></div><button class="pause" data-key="pause" aria-label="Menu">${ICONS.pause}</button>${Object.entries(NAMES).map(([k, n]) => `<div class="tb b-${k}" data-key="${k}" role="button" aria-label="${n}"><div class="face">${ICONS[k]}</div></div>`).join('')}<div class="aim"><i></i></div><div class="cancel">${ICONS.cancel}</div>`;
    root.append(this.box); const $ = s => this.box.querySelector(s); this.stick = $('.stick'); this.knob = this.stick.firstChild; this.ring = $('.aim'); this.dot = this.ring.firstChild; this.cross = $('.cancel');
    addEventListener('pointerdown', e => this.#down(e));
    addEventListener('pointermove', e => this.#move(e)); for (const k of ['pointerup', 'pointercancel']) addEventListener(k, e => this.#up(e, k === 'pointercancel'));
    // Stops page zoom, the long-press menu and the click a browser makes up after a tap, which could land on a menu that has just opened.
    addEventListener('touchstart', e => { if ((this.#live() || e.target.closest?.('[data-key]')) && e.cancelable) e.preventDefault(); }, { passive: false });
  }
  #live() { return device.touch && !this.box.hidden; }
  show(on) { this.box.hidden = !on; if (!on) this.clear(); }
  clear() { for (const f of this.fingers.values()) f.el?.classList.remove('held'); this.fingers.clear(); this.thumbs.reset(); this.#rest(); this.#aim(null); }
  #rest() { this.stickYaw = null; this.stick.classList.remove('on'); this.stick.style.left = this.stick.style.top = ''; this.knob.style.translate = ''; }
  #held(key) { return [...this.fingers.values()].some(f => f.key === key); }
  read(fight) { return this.thumbs.read({ ...fight, stick: this.stickYaw, guard: this.#held('guard'), attack: this.#held('light') }); }

  #down(e) {
    if (e.pointerType === 'mouse' || !this.#live()) return;
    const el = e.target.closest?.('[data-key]'), key = el?.dataset.key, f = { x: e.clientX, y: e.clientY, key, el };
    if (key === 'pause') return this.onPause();
    if (key) {
      el.classList.add('held'); try { navigator.vibrate?.(8); } catch {}
      if (key === 'light') this.thumbs.press(BTN.LIGHT); else if (key === 'dodge') this.thumbs.press(BTN.DODGE);
      else if (key in SKILLS) { const b = el.getBoundingClientRect(); f.x = b.x + b.width / 2; f.y = b.y + b.height / 2; f.sx = e.clientX; f.sy = e.clientY; f.reach = this.ring.offsetWidth * 0.36; f.yaw = null; this.#aim(f, 0, 0); }
    } else if (e.clientX < innerWidth * LEFT && !this.#held('stick')) {
      f.key = 'stick'; f.reach = this.stick.offsetWidth * 0.36; const pad = this.stick.offsetWidth / 2;
      f.x = Math.max(pad, f.x); f.y = Math.min(innerHeight - pad, f.y);
      this.stick.classList.add('on'); this.stick.style.left = `${f.x}px`; this.stick.style.top = `${f.y}px`;
    } else return;
    this.fingers.set(e.pointerId, f);
  }
  #move(e) {
    const f = this.fingers.get(e.pointerId); if (!f?.reach) return;
    const dx = e.clientX - f.x, dy = e.clientY - f.y, d = Math.hypot(dx, dy), k = Math.min(1, f.reach / (d || 1)), yaw = this.view - Math.atan2(dx, -dy);
    if (f.key === 'stick') { this.knob.style.translate = `${dx * k}px ${dy * k}px`; this.stickYaw = d < f.reach * DEAD ? null : yaw; return; }
    // Measured from where the thumb landed, so an off-centre tap is still a tap.
    if (f.yaw === null && Math.hypot(e.clientX - f.sx, e.clientY - f.sy) < f.reach * DRAG) return;
    f.yaw = yaw; const c = this.cross.getBoundingClientRect(); f.off = Math.hypot(e.clientX - c.x - c.width / 2, e.clientY - c.y - c.height / 2) < c.width * 0.7; this.#aim(f, dx * k, dy * k);
  }
  #up(e, lost) {
    const f = this.fingers.get(e.pointerId); if (!f) return;
    this.fingers.delete(e.pointerId); f.el?.classList.remove('held');
    if (f.key === 'stick') this.#rest();
    else if (f.key in SKILLS) { this.#aim(null); if (!f.off && !lost) this.thumbs.press(SKILLS[f.key], f.yaw); }
  }
  #aim(f, x, y) {
    this.aiming = f && !f.off ? { key: f.key, yaw: f.yaw } : null; this.ring.classList.toggle('on', !!f); this.cross.classList.toggle('on', !!f && f.yaw !== null); this.cross.classList.toggle('hot', !!f?.off);
    if (f) { this.ring.style.left = `${f.x}px`; this.ring.style.top = `${f.y}px`; this.dot.style.translate = `${x}px ${y}px`; }
  }
}
