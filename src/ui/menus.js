// Title, fighter select, room lobby, pause and result screens. Holds no game state: it draws what it is given and reports clicks.
// Interface: new Menus(root, on) · title() · create() · rooms() · password() · searching() · relay() · select(model) · result(model) · pause(online) · controls() · name() · replays(list) · film() · filming(part) · filmed() · notice(text) · busy(text) · hide().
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
    this.box.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b && !b.disabled && b.tagName !== 'FORM') on(b.dataset.do, b.dataset.v); });
    this.box.addEventListener('submit', e => { e.preventDefault(); on(e.target.dataset.do, Object.fromEntries(new FormData(e.target))); });
  }
  #put(cls, html, focus) { this.box.className = `menus ${cls}`; this.box.innerHTML = html; if (focus && !device.touch) this.box.querySelector(focus)?.focus({ preventScroll: true }); }
  hide() { this.box.className = 'menus'; this.box.innerHTML = ''; }
  notice(text) { this.note.textContent = text; this.note.classList.toggle('on', !!text); clearTimeout(this.t); if (text) this.t = setTimeout(() => this.note.classList.remove('on'), 5200); }

  title({ code = '', muted, relay, name = '' }) {
    this.#put('title', `<header><h1>Lanternfall</h1><p>One ring on the water. Two magic weapons. ${RULES.roundsToWin < 2 ? 'One knockout wins.' : `First to ${RULES.roundsToWin} rounds.`}</p></header><nav><button class="go" data-do="bot">Fight the computer</button><button data-do="find">Find an opponent</button><button data-do="rooms">Open rooms</button><button data-do="host">Create a room</button><form data-do="join"><label for="code">Join a room</label><div><input id="code" name="code" maxlength="8" placeholder="Room code" autocomplete="off" autocorrect="off" autocapitalize="characters" enterkeyhint="go" spellcheck="false" value="${esc(code)}"><button>Join</button></div></form><div class="small"><button data-do="controls">Controls</button><button data-do="mute">${muted ? 'Sound is off' : 'Sound is on'}</button></div><div class="small me"><button data-do="rename">Nickname: ${esc(name)}</button><button data-do="replays">Replays</button></div><p class="build">Version ${BUILD}${relay ? ' · Relay on' : ''}<span class="ph turn">Turn your phone sideways for a wider view.</span></p></nav>`, code ? 'input' : '.go');
  }
  /** Everyone picks a nickname before the first fight; `first` has nowhere to go back to. */
  name({ name, first }) {
    this.#put('center dim', `<section class="card"><h2>${first ? 'Pick a nickname' : 'Your nickname'}</h2><form class="stack" data-do="named"><label class="line">Up to 16 letters. Your opponent sees it, and it shows in replays and videos.<input name="name" class="plain" maxlength="16" required autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done" value="${esc(name)}"></label><p class="saved"><b>What is saved:</b> your nickname and your matches, and nothing else about you. They stay on this device. An online opponent's device also keeps the matches you play together, and either of you can make a video of them and post it.</p><button class="go">${first ? 'Start' : 'Save'}</button></form>${first ? '' : '<button data-do="leave">Back</button>'}</section>`, 'input');
  }
  /** list: null while it loads; each match carries `rate` (see interest.js) unless its rules are too old. */
  replays(list, rules, { best = false, good = 60 } = {}) {
    const when = t => new Date(t).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), who = (r, i) => `<b style="--c:${FIGHTERS[[r.a, r.b][i]]?.color ?? '#fff'}">${esc(r.names[i])}</b> <i>${FIGHTERS[[r.a, r.b][i]]?.name ?? ''}</i>`, keep = this.box.querySelector('.replays ul')?.scrollTop ?? 0;
    const row = r => { const old = r.rules !== rules, v = esc(r.id), q = r.rate; return `<li class="${q?.score >= good ? 'good' : ''}"><p>${who(r, 0)}<span>against</span>${who(r, 1)}</p>${q ? `<div class="score"><b>${q.score}</b><small>${q.score >= good ? 'Worth uploading' : 'of 100'}</small></div>` : ''}<small>${r.winner < 0 ? 'A draw' : `${esc(r.names[r.winner])} won`} · ${Math.floor(r.ticks / 3600)}:${String(Math.floor(r.ticks / 60) % 60).padStart(2, '0')} · ${when(r.at)}${r.youtube ? ' · on YouTube' : r.filmed ? ' · video made' : ''}${old ? ' · from an older version, can\'t be replayed' : ''}</small>${q?.why.length ? `<p class="why">${esc(q.why.join(', ').replace(/^./, c => c.toUpperCase()))}</p>` : ''}<div class="acts"><button data-do="watch" data-v="${v}" ${old ? 'disabled' : ''}>Watch</button><button data-do="film" data-v="${v}" ${old ? 'disabled' : ''}>Make video</button><button data-do="share" data-v="${v}">Save file</button><button data-do="forget" data-v="${v}">Delete</button></div></li>`; };
    const todo = list?.filter(r => r.rate?.score >= good && !r.filmed).length ?? 0;
    this.#put('center dim', `<section class="card wide replays"><div class="head"><h2>Replays</h2>${list?.length ? `<div class="seg"><button data-do="sort" data-v="" class="${best ? '' : 'on'}" aria-pressed="${!best}">Newest</button><button data-do="sort" data-v="best" class="${best ? 'on' : ''}" aria-pressed="${best}">Most interesting</button></div>` : ''}</div>${!list ? '<p class="wait"><span class="wick"></span>Opening your matches</p>' : list.length ? `<ul>${list.map(row).join('')}</ul>` : '<p>No matches yet. Every fight you finish is saved here.</p>'}<p class="saved">The last 60 matches stay on this device. To give one to someone else, save its file and send it: they open it here.</p><div class="row">${todo ? `<button class="go" data-do="batch">Make ${todo === 1 ? 'a video' : `${Math.min(5, todo)} videos`} of the best</button>` : ''}<label class="btn">Open match files<input type="file" accept=".lanternfall,application/json" multiple hidden></label><button data-do="leave">Back</button></div></section>`);
    const f = this.box.querySelector('input[type=file]'); f.onchange = () => f.files.length && this.on('open', [...f.files]); const ul = this.box.querySelector('.replays ul'); if (ul) ul.scrollTop = keep;
  }
  film({ names, hero, why }) {
    const pick = (name, rows, on) => `<select name="${name}">${rows.map(([v, t]) => `<option value="${v}" ${v === on ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
    this.#put('center dim', `<section class="card"><h2>Make a video</h2><p>${esc(names.join(' vs '))}</p>${why ? `<p><strong>${esc(why)}</strong></p>` : `<form class="stack" data-do="roll"><label class="line">Seen from${pick('view', [[String(hero), `${names[hero]}'s side`], [String(1 - hero), `${names[1 - hero]}'s side`], ['arena', 'The ring, both fighters']], String(hero))}</label><label class="line">Size${pick('size', [['1920x1080', 'YouTube, 1080p'], ['3840x2160', 'YouTube, 4K (slower, big file)'], ['1080x1920', 'YouTube Shorts, upright']])}</label><button class="go">Make video</button></form>`}<button data-do="unwatch">Back</button></section>`);
  }
  filming(part, note = '') {
    if (!this.box.querySelector('.filming')) this.#put('center', '<section class="card filming"><h2>Making the video</h2><p class="note"></p><div class="track"><i></i></div><p class="pct"></p><p class="saved">Keep this page open.</p><button data-do="unwatch">Cancel</button></section>');
    this.box.querySelector('.note').textContent = note; this.box.querySelector('.track i').style.setProperty('--v', part); this.box.querySelector('.pct').textContent = `${Math.floor(part * 100)}%`;
  }
  /** One line under a video: how its upload is going. */
  sending(i, text) { const e = this.box.querySelectorAll('.reels .state')[i]; if (e) e.textContent = text; }
  /** reels: [{file, url, still, title, text, up}], everything a YouTube upload asks for. up: {id, privacy} once it is there. direct: the game can upload by itself. busy: it is doing so. */
  filmed(reels, { direct = false, busy = false, privacy = 'public' } = {}) {
    const left = reels.filter(r => !r.up).length, saved = `${reels.length > 1 ? 'They are' : 'It is'} in your downloads too.`;
    this.#put('center dim', `<section class="card wide reels"><h2>${reels.length > 1 ? `${reels.length} videos ready` : 'Video ready'}</h2><p>${direct ? left ? `Upload with the title, description and thumbnail below. ${saved}` : `On YouTube. ${saved}` : `${reels.length > 1 ? 'They are' : 'It is'} in your downloads. For each: open YouTube, drop the video in, then paste the title and description.`}</p><ul>${reels.map((r, i) => `<li>${r.still ? `<img src="${r.still}" alt="">` : ''}<div><b>${esc(r.title)}</b><small>${esc(r.file)}, ${r.mb} MB</small>${direct ? `<p class="state" role="status">${r.up ? `On YouTube, ${r.up.privacy}` : esc(r.fail ?? '')}</p>` : ''}<div class="acts">${r.up ? `<a class="btn go" href="https://youtu.be/${esc(r.up.id)}" target="_blank" rel="noopener">See it</a>` : ''}<button data-do="copyTitle" data-v="${i}">Copy title</button><button data-do="copyText" data-v="${i}">Copy description</button>${r.still ? `<a class="btn" href="${r.still}" download="${esc(r.file.replace(/mp4$/, 'jpg'))}">Save thumbnail</a>` : ''}<a class="btn" href="${r.url}" download="${esc(r.file)}">Save video again</a></div></div></li>`).join('')}</ul>${busy ? '<div class="row"><button data-do="stopUpload">Stop uploading</button></div>' : direct && left ? `<form class="row send" data-do="upload"><label class="line">Who can see ${left > 1 ? 'them' : 'it'}<select name="privacy">${[['public', 'Everyone (public)'], ['unlisted', 'Only people with the link'], ['private', 'Only me']].map(([v, t]) => `<option value="${v}" ${v === privacy ? 'selected' : ''}>${t}</option>`).join('')}</select></label><button class="go">Upload ${left > 1 ? `${left} videos` : ''} to YouTube</button><button type="button" data-do="unwatch">Done</button></form>` : `<div class="row">${direct ? '' : '<a class="btn go" href="https://www.youtube.com/upload" target="_blank" rel="noopener">Open YouTube upload</a>'}<button data-do="unwatch">Done</button></div>`}</section>`);
  }
  busy(text) { this.#put('center', `<section class="card"><div class="wick"></div><p>${esc(text)}</p><button data-do="leave">Cancel</button></section>`); }

  /** The room maker chooses who can find the room and whether it needs a password. */
  create({ listed }) {
    this.#put('center dim', `<section class="card"><h2>Create a room</h2><form class="stack" data-do="make"><label class="check"><input type="checkbox" name="listed" ${listed ? 'checked' : ''}><span>Show it in Open rooms<small>Anyone can find it there. Turn this off and only people with the code can.</small></span></label><label class="line">Password (optional)<input name="password" class="plain" maxlength="24" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false"></label><button class="go">Create room</button></form><button data-do="leave">Back</button></section>`, '.go');
  }
  /** rooms: null while the first answers are on their way. Redrawn only when something changed, so a tap is never lost. */
  rooms(rooms, error = '') {
    const key = JSON.stringify([rooms?.map(r => r.code), error]), open = this.box.querySelector('.rooms'); if (open && open.dataset.key === key) return;
    const row = r => `<li><button data-do="enter" data-v="${r.code}"><b>${r.code[0]}${r.code.slice(1).toLowerCase()}</b><span>${r.auto ? 'Wants any opponent' : r.locked ? 'Needs a password' : 'Open to anyone'}</span>${r.locked ? `<i>${ICONS.lock}Password</i>` : '<i>Join</i>'}</button></li>`;
    const body = error ? `<p>${esc(error)}</p>` : !rooms ? '<p class="wait"><span class="wick"></span>Looking for rooms</p>' : rooms.length ? `<ul>${rooms.map(row).join('')}</ul>` : '<p>No open rooms right now. Create one and it shows up here for others.</p>';
    const html = `<section class="card wide rooms"><h2>Open rooms</h2>${body}<div class="row"><button class="${rooms?.length ? '' : 'go'}" data-do="host">Create a room</button><button data-do="leave">Back</button></div></section>`, held = open && document.activeElement?.closest?.('[data-do]')?.dataset;
    this.#put('center dim', html); this.box.querySelector('.rooms').dataset.key = key;
    if (held) this.box.querySelector(`[data-do="${held.do}"]${held.v ? `[data-v="${held.v}"]` : ''}`)?.focus({ preventScroll: true });
  }
  password(code, wrong) {
    this.#put('center dim', `<section class="card"><h2>Password needed</h2><p>${wrong ? '<strong>That password is wrong.</strong> Try again.' : `Room ${esc(code)} is locked. Ask the other player for the password.`}</p><form class="stack" data-do="key"><label class="line">Password<input name="password" class="plain" maxlength="24" required autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="go"></label><button class="go">Join</button></form><button data-do="leave">Cancel</button></section>`);
    this.box.querySelector('input').focus({ preventScroll: true });
  }
  searching(seconds) {
    const t = `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`, hint = seconds > 25 ? 'Nobody else is looking yet. Keep this open and you\'ll be matched as soon as someone is.' : 'The fight starts as soon as someone is found.';
    if (!this.box.querySelector('.searching')) this.#put('center dim', '<section class="card searching"><div class="wick"></div><h2>Looking for an opponent</h2><p class="time"></p><p class="tip"></p><button data-do="stopFind">Cancel</button></section>');
    this.box.querySelector('.time').textContent = t; const tip = this.box.querySelector('.tip'); if (tip.textContent !== hint) tip.textContent = hint;
  }
  relay(server) { this.#put('center dim', `<section class="card"><h2>Use this relay?</h2><p>${esc(server)} will carry your online matches when the two networks can't connect directly. The login is saved in this browser only.</p><button class="go" data-do="relayYes">Use it</button><button data-do="leave">No</button></section>`, '.go'); }

  /** m: {pick, foe, level, find, room: null | {code, open, ready, theirPick, theirReady, link, listed, password}} */
  select(m) {
    const card = id => `<button class="pick ${id === m.pick ? 'on' : ''}" style="--c:${FIGHTERS[id].color}" data-do="pick" data-v="${id}" aria-pressed="${id === m.pick}"><b>${FIGHTERS[id].name}</b><span>${FIGHTERS[id].title}</span></button>`, r = m.room;
    const list = this.box.querySelector('.roster'), listAt = list && [list.scrollLeft, list.scrollTop];
    const scroll = this.box.querySelector('.about')?.scrollTop ?? 0, held = document.activeElement?.closest?.('[data-do]')?.dataset, same = this.shown === m.pick; this.shown = m.pick;
    const foot = r ? `<div class="room">${r.open ? `<p>${r.theirPick ? `${esc(r.theirName || 'Opponent')}: <b>${FIGHTERS[r.theirPick].name}</b>` : 'Opponent is choosing'}<span>${r.theirReady ? 'Ready' : 'Not ready yet'}</span></p>` : `<p>${r.offline ? 'Reconnecting your room. The code stays the same.' : r.listed ? (r.password ? 'Listed in Open rooms. Send the password to your opponent.' : 'Open to anyone. You can also send the code.') : 'Send this code to your opponent'}${r.password ? `<span class="pass">Password: <b>${esc(r.password)}</b></span>` : ''}</p><div class="code"><b>${r.code || '·····'}</b><button data-do="copy" ${r.code ? '' : 'disabled'}>${r.link ? 'Copy link' : 'Copy code'}</button></div>`}</div><button class="go" data-do="ready" ${r.open ? '' : 'disabled'}>${r.open ? (r.ready ? 'Waiting for opponent' : 'Ready') : 'Waiting for opponent'}</button>`
      : m.find ? '<p class="any">You get matched with anyone who is looking.</p><button class="go" data-do="search">Find an opponent</button>'
      : `<label class="field"><span class="cap">Opponent</span><select data-field="foe"><option value="">Anyone</option>${ORDER.map(id => `<option value="${id}" ${id === m.foe ? 'selected' : ''}>${FIGHTERS[id].name}</option>`).join('')}</select></label><div class="field"><span class="cap">Difficulty</span><div class="seg">${LEVELS.map((l, i) => `<button data-do="level" data-v="${i}" class="${i === m.level ? 'on' : ''}" aria-pressed="${i === m.level}">${l}</button>`).join('')}</div></div><button class="go" data-do="fight">Fight</button>`;
    this.#put('select', `<div class="roster"><button class="back" data-do="leave">Back</button><h2>Choose your fighter</h2>${ORDER.map(card).join('')}</div><div class="about ${same ? 'still' : ''}" style="--c:${FIGHTERS[m.pick].color}">${kit(m.pick)}</div><footer>${foot}</footer>`);
    // The page is rebuilt on every choice; the list must not jump back to its start.
    { const l = this.box.querySelector('.roster'); if (listAt) [l.scrollLeft, l.scrollTop] = listAt; else l.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }
    if (same) this.box.querySelector('.about').scrollTop = scroll;
    if (held) this.box.querySelector(`[data-do="${held.do}"]${held.v !== undefined ? `[data-v="${held.v}"]` : ''}`)?.focus({ preventScroll: true });
    const f = this.box.querySelector('[data-field=foe]'); if (f) f.onchange = () => this.on('foe', f.value);
  }
  result({ won, draw, name, score, online, auto, waiting, theirAgain, saved }) {
    this.#put('result', `<section><h2>${draw ? 'A draw' : won ? 'You win' : 'You lose'}</h2><p>${draw ? 'Time ran out with equal health.' : `${esc(name)} takes the ring ${score}.`}</p><div class="row"><button class="go" data-do="again" ${waiting ? 'disabled' : ''}>${waiting ? 'Waiting for opponent' : 'Rematch'}</button>${auto ? '<button data-do="next">New opponent</button>' : ''}<button data-do="change">Change fighter</button>${saved ? `<button data-do="watch" data-v="${esc(saved)}">Watch replay</button><button data-do="film" data-v="${esc(saved)}">Make video</button>` : ''}<button data-do="leave">${online ? 'Leave room' : 'Main menu'}</button></div>${theirAgain && !waiting ? '<p class="hint">Your opponent wants a rematch.</p>' : ''}</section>`, '.go');
  }
  pause(online, muted, speed) { this.#put('center dim', `<section class="card"><h2>${online ? 'Menu' : 'Paused'}</h2>${online ? '<p>The fight keeps going while this is open.</p>' : ''}<button class="go" data-do="resume">Resume</button><label class="field pc">Mouse speed<input type="range" min="0.3" max="2.5" step="0.1" value="${speed}"></label><button data-do="controls">Controls</button><button data-do="mute">${muted ? 'Sound is off' : 'Sound is on'}</button><button data-do="leave">${online ? 'Leave room' : 'Quit to menu'}</button></section>`, '.go'); this.box.querySelector('input').oninput = e => this.on('speed', e.target.value); }
  controls() {
    const rows = [['Mouse', 'Look around. You attack where you look.'], ['W A S D', 'Run anywhere. W goes the way you look.'], ['Tab', 'Turn to your opponent if you lose sight of them.'], ['Left click or J', 'Attack. Press again for the second and third swing.'], ['Right click, Shift or K', 'Guard. Raise it just before a hit lands to parry: no damage, and they are stunned for over a second. You must face the hit.'], ['Space', 'Dodge. You can\'t be hit in the first quarter second. While stunned by a hit, it breaks you free. Costs stamina.'], ['Q  E  R', 'Abilities. Each has its own wait.'], ['F', 'Ultimate, once the meter is full. It fills as you deal and take damage.'], ['Esc', 'Menu']];
    const taps = [['Left thumb', 'Drag anywhere on the left to run.'], [ICONS.light, 'Attack. It finds your opponent by itself. Hold it to keep swinging, and to walk up to them from afar.'], ['1  2  3', 'Skills. Tap: goes at your opponent. Hold and drag: an arrow shows where it will go, let go to use it, or let go on the cross to keep it.'], ['★', 'Ultimate, once the meter is full. It fills as you deal and take damage. You can drag to aim it too.'], [ICONS.guard, 'Hold to guard. Press it just before a hit lands to parry: no damage, and they are stunned for over a second.'], [ICONS.dodge, 'Dodge the way you run. You can\'t be hit in the first quarter second. While stunned by a hit, it breaks you free. Costs stamina.']];
    const list = (cls, r) => `<dl class="${cls}">${r.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
    this.#put('center dim', `<section class="card wide"><h2>Controls</h2>${list('pc', rows)}${list('ph', taps)}<p>${RULES.roundsToWin < 2 ? 'One knockout wins the match. If time runs out, more health left wins.' : `First to win ${RULES.roundsToWin} rounds takes the match.`}<span class="pc"> Gamepads work too: the right stick looks, X attacks, RB guards, A dodges, LB, Y and B are abilities, RT is the ultimate.</span></p><button class="go" data-do="closeControls">Close</button></section>`, '.go');
  }
}
