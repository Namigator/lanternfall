// The fight display. Interface: new Hud(root) · begin(state, side, names, watching) · update(state, side, rtt) · number(xy, dmg, opts) · call(text, kind) · banner(big, small, ticks) · ult(name, color, side) · show(on).
import { FIGHTERS, RULES } from '../data/fighters.js';
import { duo } from './device.js';

const KEYS = [['q', 'Q', '1'], ['e', 'E', '2'], ['r', 'R', '3'], ['f', 'F', '★']];
const el = (cls, html = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; return d; };

export class Hud {
  constructor(root) {
    this.root = el('hud'); root.append(this.root); this.root.hidden = true;
    const side = k => `<div class="bar-side ${k}"><div class="who"><b></b><span></span></div><div class="hp"><i class="lag"></i><i class="now"></i></div><div class="under"><div class="stam"><i></i></div><div class="stacks"></div></div><div class="meter"><i></i><em>Ultimate ready</em></div></div>`;
    this.root.innerHTML = `<div class="top">${side('mine')}<div class="clock"><b></b><div class="pips"><span></span><span></span></div></div>${side('theirs')}</div><div class="combo mine-c"></div><div class="combo theirs-c"></div><div class="keys"></div><div class="banner"><b></b><span></span></div><div class="calls"></div><div class="numbers"></div><div class="ultcard"><b></b></div><div class="net"></div><div class="dot"></div><div class="find" data-key="find"><i></i><span class="pc">Tab</span></div><div class="free"><kbd>${duo('Space', 'Dodge')}</kbd> Break free</div>`;
    this.$ = s => this.root.querySelector(s); this.sides = [this.$('.mine'), this.$('.theirs')].map(r => ({ r, now: r.querySelector('.now'), lag: r.querySelector('.lag'), stam: r.querySelector('.stam i'), meter: r.querySelector('.meter i'), box: r.querySelector('.meter'), stacks: r.querySelector('.stacks'), shown: 1 }));
    this.pool = Array.from({ length: 28 }, () => { const n = el('num'); this.$('.numbers').append(n); return n; }); this.next = 0; this.memo = new Map();
  }
  show(on) { this.root.hidden = !on; }
  #set(node, key, value) { const k = node; let m = this.memo.get(k); if (!m) this.memo.set(k, m = {}); if (m[key] === value) return; m[key] = value; if (key === 'text') node.textContent = value; else if (key.startsWith('.')) node.classList.toggle(key.slice(1), value); else node.style.setProperty(key, value); }

  begin(s, side, names, watching = false) {
    this.root.classList.toggle('watching', watching);
    this.memo.clear(); this.$('.calls').innerHTML = ''; this.$('.banner').className = 'banner'; this.$('.ultcard').className = 'ultcard';
    [s.f[side], s.f[1 - side]].forEach((f, i) => { const d = FIGHTERS[f.id], u = this.sides[i]; u.r.style.setProperty('--c', d.color); u.r.querySelector('b').textContent = names[i ? 1 - side : side]; u.r.querySelector('.who span').textContent = d.name; u.shown = 1; u.stacks.innerHTML = d.stack ? `<em>${d.stack.name}</em>${'<i></i>'.repeat(d.stack.max ?? RULES.stackMax)}` : ''; });
    const me = FIGHTERS[s.f[side].id]; this.$('.keys').style.setProperty('--c', me.color);
    this.$('.keys').innerHTML = KEYS.map(([k, key, tap]) => `<div class="key tb b-${k} ${k === 'f' ? 'big' : ''}" data-key="${k}" role="button" aria-label="${me.moves[k].name}"><div class="face"><b>${duo(key, tap)}</b><i></i><s></s></div><span>${me.moves[k].name}</span></div>`).join('');
    this.keyEls = [...this.root.querySelectorAll('.key')].map(k => ({ k, cd: k.querySelector('i'), num: k.querySelector('s') }));
  }
  update(s, side, dt, net) {
    [s.f[side], s.f[1 - side]].forEach((f, i) => {
      const d = FIGHTERS[f.id], u = this.sides[i], hp = Math.max(0, f.hp / d.hp); if (f.act !== 'hurt' || hp > u.shown) u.shown += (hp - u.shown) * Math.min(1, dt * 5);
      this.#set(u.now, '--v', (f.hp > 0 ? Math.max(0.015, hp) : 0).toFixed(3)); this.#set(u.lag, '--v', Math.max(hp, u.shown).toFixed(3)); this.#set(u.stam, '--v', (f.stamina / RULES.stamina).toFixed(2)); this.#set(u.meter, '--v', (f.meter / 100).toFixed(2));
      this.#set(u.box, '.full', f.meter >= 100); this.#set(u.r, '.low', hp < 0.25); this.#set(u.stam, '.dry', f.stamina < RULES.dodgeCost);
      if (d.stack) { const n = f.stack; if (u.n !== n) { u.n = n; [...u.stacks.querySelectorAll('i')].forEach((p, k) => p.classList.toggle('on', k < n)); } }
      const hit = s.f[i ? 1 - side : side], box = this.$(i ? '.mine-c' : '.theirs-c'); // A fighter's combo is counted on whoever is being hit.
      this.#set(box, '.on', hit.combo >= 2); if (hit.combo >= 2) { const t = `${hit.combo} hits  ${hit.comboDmg}`; if (box._t !== t) { box._t = t; box.innerHTML = `<b>${hit.combo}</b> hits<span>${hit.comboDmg} damage</span>`; } }
    });
    const clock = this.$('.clock b'), sec = Math.ceil(s.clock / 60); this.#set(clock, 'text', String(sec)); this.#set(clock, '.hurry', sec <= 10);
    this.root.querySelectorAll('.pips span').forEach((p, i) => { const n = s.f[i ? 1 - side : side].wins, t = RULES.roundsToWin < 2 ? '' : '●'.repeat(Math.min(n, RULES.roundsToWin)) + '○'.repeat(Math.max(0, RULES.roundsToWin - n)); this.#set(p, 'text', t); });
    const me = s.f[side], def = FIGHTERS[me.id];
    this.keyEls.forEach((k, i) => { const m = def.moves[KEYS[i][0]], left = i < 3 ? me.cd[i] / m.cd : 1 - me.meter / 100, on = left <= 0; this.#set(k.cd, '--v', left.toFixed(2)); this.#set(k.k, '.ready', on); this.#set(k.num, 'text', i < 3 && me.cd[i] > 0 ? (me.cd[i] / 60 < 1 ? (me.cd[i] / 60).toFixed(1) : String(Math.ceil(me.cd[i] / 60))) : ''); });
    this.#set(this.$('.net'), 'text', net ?? '');
    const stuck = me.act === 'hurt' && !me.locked && me.stun > 5 && me.stamina >= RULES.escapeCost; this.#set(this.$('.free'), '.on', stuck); this.onStuck?.(stuck);
  }
  /** Which screen edge the opponent is past: 'l', 'r' or '' when they are in view. */
  locate(edge) { const f = this.$('.find'); this.#set(f, '.l', edge === 'l'); this.#set(f, '.r', edge === 'r'); }
  number(xy, dmg, { heavy, small, color, mine }) {
    if (!xy) return; const n = this.pool[this.next = (this.next + 1) % this.pool.length];
    n.textContent = dmg; n.className = 'num'; n.style.left = `${xy[0] + (Math.random() - 0.5) * 34}px`; n.style.top = `${xy[1] - 20 + (Math.random() - 0.5) * 20}px`; n.style.setProperty('--c', mine ? '#ff6a5c' : color); void n.offsetWidth; n.className = `num go ${heavy ? 'heavy' : ''} ${small ? 'small' : ''}`;
  }
  call(text, mine, kind = '') { const box = this.$('.calls'), c = el(`call ${mine ? 'l' : 'r'} ${kind}`); c.textContent = text; for (const o of [...box.children]) if (o.classList.contains(mine ? 'l' : 'r')) o.remove(); box.append(c); setTimeout(() => c.remove(), 1100); }
  banner(big, small = '', ms = 1300) { const b = this.$('.banner'); b.querySelector('b').textContent = big; b.querySelector('span').textContent = small; b.className = 'banner'; void b.offsetWidth; b.className = 'banner on'; clearTimeout(this.t); this.t = setTimeout(() => { b.className = 'banner'; }, ms); }
  ult(name, color, mine) { const u = this.$('.ultcard'); u.querySelector('b').textContent = name; u.style.setProperty('--c', color); u.className = 'ultcard'; void u.offsetWidth; u.className = `ultcard on ${mine ? 'l' : 'r'}`; clearTimeout(this.u); this.u = setTimeout(() => { u.className = 'ultcard'; }, 950); }
}
