// Title, fighter select, room lobby, pause and result screens. Holds no game state: it draws what it is given and reports clicks.
// Interface: new Menus(root, on) · title() · select(model) · result(model) · pause(online) · controls() · notice(text) · busy(text) · hide().
// `on` receives (action, value).
import { FIGHTERS, ORDER, RULES, moveDamage } from '../data/fighters.js';
import { BUILD } from '../data/network.js';
import { device, duo } from './device.js';
import { ICONS } from './icons.js';

const LEVELS = ['Gentle', 'Steady', 'Ruthless'];
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const SLOTS = [['l1', 'Click', ICONS.light], ['q', 'Q', '1'], ['e', 'E', '2'], ['r', 'R', '3'], ['f', 'F', '★']];

function kit(id) {
  const d = FIGHTERS[id], m = d.moves, chain = ['l1', 'l2', 'l3'].map(k => moveDamage(m[k]));
  const row = ([k, key, tap]) => { const v = m[k], dmg = k === 'l1' ? chain.join(' + ') : moveDamage(v) || '', cd = v.cd ? `${+(v.cd / 60).toFixed(1)} s` : v.ult ? 'Full meter' : ''; return `<li><kbd>${duo(key, tap)}</kbd><div><b>${k === 'l1' ? 'Three-hit chain' : v.name}</b><p>${k === 'l1' ? 'The third swing hits hardest.' : v.text}</p></div><div class="stat"><b>${dmg}</b><span>${cd}</span></div></li>`; };
  const [tn, ...tt] = d.trait.split(': '), trait = tt.join(': ');
  return `<h2>${d.name}</h2><p class="sub">${d.title}</p><p>${d.blurb}</p><div class="figures"><span><b>${d.hp}</b> health</span><span><b>${Math.round(d.speed * 600) / 10}</b> m/s</span></div><p class="trait"><b>${tn}.</b> ${trait[0].toUpperCase()}${trait.slice(1)}</p><div class="kit-head"><span>Damage</span></div><ul class="kit">${SLOTS.map(row).join('')}</ul>`;
}

export class Menus {
  constructor(root, on) {
    this.box = document.createElement('div'); this.box.className = 'menus'; root.append(this.box); this.on = on;
    this.note = document.createElement('div'); this.note.className = 'notice'; this.note.setAttribute('role', 'status'); root.append(this.note);
    this.box.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b && !b.disabled) on(b.dataset.do, b.dataset.v); });
    this.box.addEventListener('submit', e => { e.preventDefault(); on('join', new FormData(e.target).get('code')); });
  }
  #put(cls, html, focus) { this.box.className = `menus ${cls}`; this.box.innerHTML = html; if (focus && !device.touch) this.box.querySelector(focus)?.focus({ preventScroll: true }); }
  hide() { this.box.className = 'menus'; this.box.innerHTML = ''; }
  notice(text) { this.note.textContent = text; this.note.classList.toggle('on', !!text); clearTimeout(this.t); if (text) this.t = setTimeout(() => this.note.classList.remove('on'), 5200); }

  title({ code = '', muted }) {
    this.#put('title', `<header><h1>Lanternfall</h1><p>One ring on the water. Two magic weapons. ${RULES.roundsToWin < 2 ? 'One knockout wins.' : `First to ${RULES.roundsToWin} rounds.`}</p></header><nav><button class="go" data-do="bot">Fight the computer</button><button data-do="host">Create a room</button><form><label for="code">Join a room</label><div><input id="code" name="code" maxlength="8" placeholder="Room code" autocomplete="off" autocorrect="off" autocapitalize="characters" enterkeyhint="go" spellcheck="false" value="${esc(code)}"><button>Join</button></div></form><div class="small"><button data-do="controls">Controls</button><button data-do="mute">${muted ? 'Sound is off' : 'Sound is on'}</button></div><p class="build">Version ${BUILD}<span class="ph turn">Turn your phone sideways for a wider view.</span></p></nav>`, code ? 'input' : '.go');
  }
  busy(text) { this.#put('center', `<section class="card"><div class="wick"></div><p>${esc(text)}</p><button data-do="leave">Cancel</button></section>`); }

  /** m: {pick, foe, level, room: null | {code, open, ready, theirPick, theirReady, link}} */
  select(m) {
    const card = id => `<button class="pick ${id === m.pick ? 'on' : ''}" style="--c:${FIGHTERS[id].color}" data-do="pick" data-v="${id}" aria-pressed="${id === m.pick}"><b>${FIGHTERS[id].name}</b><span>${FIGHTERS[id].title}</span></button>`, r = m.room;
    const scroll = this.box.querySelector('.about')?.scrollTop ?? 0, held = document.activeElement?.closest?.('[data-do]')?.dataset, same = this.shown === m.pick; this.shown = m.pick;
    const foot = r ? `<div class="room">${r.open ? `<p>${r.theirPick ? `Opponent: <b>${FIGHTERS[r.theirPick].name}</b>` : 'Opponent is choosing'}<span>${r.theirReady ? 'Ready' : 'Not ready yet'}</span></p>` : `<p>${r.offline ? 'Reconnecting your room. The code stays the same.' : 'Send this code to your opponent'}</p><div class="code"><b>${r.code || '·····'}</b><button data-do="copy" ${r.code ? '' : 'disabled'}>${r.link ? 'Copy link' : 'Copy code'}</button></div>`}</div><button class="go" data-do="ready" ${r.open ? '' : 'disabled'}>${r.open ? (r.ready ? 'Waiting for opponent' : 'Ready') : 'Waiting for opponent'}</button>`
      : `<label class="field"><span class="cap">Opponent</span><select data-field="foe"><option value="">Anyone</option>${ORDER.map(id => `<option value="${id}" ${id === m.foe ? 'selected' : ''}>${FIGHTERS[id].name}</option>`).join('')}</select></label><div class="field"><span class="cap">Difficulty</span><div class="seg">${LEVELS.map((l, i) => `<button data-do="level" data-v="${i}" class="${i === m.level ? 'on' : ''}" aria-pressed="${i === m.level}">${l}</button>`).join('')}</div></div><button class="go" data-do="fight">Fight</button>`;
    this.#put('select', `<div class="roster"><button class="back" data-do="leave">Back</button><h2>Choose your fighter</h2>${ORDER.map(card).join('')}</div><div class="about ${same ? 'still' : ''}" style="--c:${FIGHTERS[m.pick].color}">${kit(m.pick)}</div><footer>${foot}</footer>`);
    if (same) this.box.querySelector('.about').scrollTop = scroll;
    if (held) this.box.querySelector(`[data-do="${held.do}"]${held.v !== undefined ? `[data-v="${held.v}"]` : ''}`)?.focus({ preventScroll: true });
    const f = this.box.querySelector('[data-field=foe]'); if (f) f.onchange = () => this.on('foe', f.value);
  }
  result({ won, draw, name, score, online, waiting, theirAgain }) {
    this.#put('result', `<section><h2>${draw ? 'A draw' : won ? 'You win' : 'You lose'}</h2><p>${draw ? 'Time ran out with equal health.' : `${esc(name)} takes the ring ${score}.`}</p><div class="row"><button class="go" data-do="again" ${waiting ? 'disabled' : ''}>${waiting ? 'Waiting for opponent' : 'Rematch'}</button><button data-do="change">Change fighter</button><button data-do="leave">${online ? 'Leave room' : 'Main menu'}</button></div>${theirAgain && !waiting ? '<p class="hint">Your opponent wants a rematch.</p>' : ''}</section>`, '.go');
  }
  pause(online, muted, speed) { this.#put('center dim', `<section class="card"><h2>${online ? 'Menu' : 'Paused'}</h2>${online ? '<p>The fight keeps going while this is open.</p>' : ''}<button class="go" data-do="resume">Resume</button><label class="field">${duo('Mouse speed', 'Look speed')}<input type="range" min="0.3" max="2.5" step="0.1" value="${speed}"></label><button data-do="controls">Controls</button><button data-do="mute">${muted ? 'Sound is off' : 'Sound is on'}</button><button data-do="leave">${online ? 'Leave room' : 'Quit to menu'}</button></section>`, '.go'); this.box.querySelector('input').oninput = e => this.on('speed', e.target.value); }
  controls() {
    const rows = [['Mouse', 'Look around. You attack where you look.'], ['W A S D', 'Run anywhere. W goes the way you look.'], ['Tab', 'Turn to your opponent if you lose sight of them.'], ['Left click or J', 'Attack. Press again for the second and third swing.'], ['Right click, Shift or K', 'Guard. Raise it just before a hit lands to parry: no damage, and they are stunned for over a second. You must face the hit.'], ['Space', 'Dodge. You can\'t be hit in the first quarter second. While stunned by a hit, it breaks you free. Costs stamina.'], ['Q  E  R', 'Abilities. Each has its own wait.'], ['F', 'Ultimate, once the meter is full. It fills as you deal and take damage.'], ['Esc', 'Menu']];
    const taps = [['Left side', 'Drag to run anywhere.'], ['Right side', 'Drag to look around. You attack where you look. A drag that starts on a button also turns the view.'], [ICONS.find, 'Turn to your opponent. The orange arrow at the screen edge does the same.'], [ICONS.light, 'Attack. Tap again for the second and third swing.'], [ICONS.guard, 'Hold to guard. Press it just before a hit lands to parry: no damage, and they are stunned for over a second. You must face the hit.'], [ICONS.dodge, 'Dodge. You can\'t be hit in the first quarter second. While stunned by a hit, it breaks you free. Costs stamina.'], ['1  2  3', 'Abilities. Each has its own wait.'], ['★', 'Ultimate, once the meter is full. It fills as you deal and take damage.']];
    const list = (cls, r) => `<dl class="${cls}">${r.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
    this.#put('center dim', `<section class="card wide"><h2>Controls</h2>${list('pc', rows)}${list('ph', taps)}<p>${RULES.roundsToWin < 2 ? 'One knockout wins the match. If time runs out, more health left wins.' : `First to win ${RULES.roundsToWin} rounds takes the match.`}<span class="pc"> Gamepads work too: the right stick looks, X attacks, RB guards, A dodges, LB, Y and B are abilities, RT is the ultimate.</span></p><button class="go" data-do="closeControls">Close</button></section>`, '.go');
  }
}
