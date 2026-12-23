// Wires the parts together: menus choose, a match ticks at 60 Hz, the stage and HUD draw it.
// URL: #room=CODE opens the join box filled in · ?local=1 plays rooms between two tabs · ?lag=ms adds delay there.
import './ui/style.css';
import { Stage } from './view/stage.js';
import { Hud } from './ui/hud.js';
import { Menus } from './ui/menus.js';
import { Input } from './game/input.js';
import { Touch } from './game/touch.js';
import { device, fillScreen } from './ui/device.js';
import { BotMatch, NetMatch } from './game/match.js';
import { Sound } from './audio/sound.js';
import { hostRoom, joinRoom, cleanCode } from './net/transport.js';
import { FIGHTERS, ORDER, RULES } from './data/fighters.js';

const $ = id => document.getElementById(id), ui = $('ui'), local = new URLSearchParams(location.search).has('local'), TICK = 1 / 60;
const stage = new Stage($('view'), device.touch), hud = new Hud(ui), sound = new Sound(), input = new Input(stage.renderer.domElement), touch = new Touch(ui, input);
const saved = (() => { try { return JSON.parse(localStorage.getItem('lanternfall-choice')) ?? {}; } catch { return {}; } })();
const app = { screen: 'title', match: null, paused: false, pick: FIGHTERS[saved.pick] ? saved.pick : 'hour', foe: FIGHTERS[saved.foe] ? saved.foe : '', level: saved.level ?? 1, speed: saved.speed ?? 1, room: null, lobby: null, carry: 0, last: performance.now(), over: false, busy: false };
const remember = () => { try { localStorage.setItem('lanternfall-choice', JSON.stringify({ pick: app.pick, foe: app.foe, level: app.level, speed: app.speed })); } catch {} };
input.speed = app.speed;
/** Where the opponent is from here, as a camera angle. */
const toFoe = () => { const m = app.match, a = m.state.f[m.side], b = m.state.f[1 - m.side]; return Math.atan2(b.x - a.x, b.z - a.z); };

stage.onNumber = (at, dmg, o) => hud.number(stage.project(at), dmg, { ...o, mine: app.match && o.who === app.match.side });
stage.onCall = (text, who, kind) => hud.call(text, who === app.match?.side, kind);
stage.onSound = (n, o) => sound.play(n, o);
stage.onFlash = (color, a) => { const f = $('flash'); f.style.background = color; f.animate([{ opacity: Math.min(0.35, a * 1.4) }, { opacity: 0 }], { duration: 220 }); };

// ---- Screens
function goTitle(notice) {
  endMatch(); app.room?.close(); app.room = null; app.lobby = null; app.screen = 'title'; stage.preview(['wick', 'hour']); menus.title({ code: cleanCode(new URLSearchParams(location.hash.slice(1)).get('room') ?? ''), muted: sound.muted }); menus.notice(notice ?? '');
}
const drawSelect = () => menus.select({ pick: app.pick, foe: app.foe, level: app.level, room: app.lobby });
function goSelect() { endMatch(); app.screen = 'select'; stage.preview([app.pick]); drawSelect(); }
function endMatch() { app.match = null; app.paused = false; app.over = false; input.enabled = false; input.unlock(); showFight(false); }
function showFight(on) { hud.show(on); touch.show(on); }

async function startMatch(make, a, b) {
  if (app.busy) return;
  app.busy = true; menus.busy('Lighting the lanterns'); const room = app.room;
  await new Promise(r => setTimeout(r, 30)); await stage.cast(a, b);
  app.busy = false; if (app.room !== room) return; // The player left or the room closed while shaders compiled.
  app.match = make(); app.screen = 'fight'; app.paused = false; app.over = false; app.carry = 0; app.last = performance.now();
  menus.hide(); hud.begin(app.match.state, app.match.side); showFight(true); hud.banner(RULES.roundsToWin < 2 ? 'Ready' : 'Round 1', `${FIGHTERS[a].name} against ${FIGHTERS[b].name}`, 1900); sound.play('gong'); input.enabled = true; input.read(); input.lookAt(toFoe(), true); input.lock(); document.activeElement?.blur();
  for (const m of early.splice(0)) app.match.receive?.(m);
}
function botMatch() { const b = app.foe || ORDER.filter(id => id !== app.pick)[Math.floor(Math.random() * 4)]; app.lastFoe = b; startMatch(() => new BotMatch({ a: app.pick, b, level: app.level, seed: (Math.random() * 1e6) | 0, onEvents }), app.pick, b); }

function onEvents(events) {
  const m = app.match; if (!m) return;
  stage.handle(events, m.state);
  for (const e of events) {
    if (e.k === 'ult') hud.ult(e.name, FIGHTERS[m.state.f[e.who].id].color, e.who === m.side);
    else if (e.k === 'go') { hud.banner('Fight', '', 650); sound.play('gong'); }
    else if (e.k === 'round') { input.lookAt(toFoe(), true); hud.banner(`Round ${e.round}`, '', 1500); sound.play('gong'); }
    else if (e.k === 'turn') { if (e.who === m.side) input.lookAt(toFoe()); }
    // Online, a guessed knockout can still be taken back for the next few ticks, so it is announced once it is certain.
    else if (e.k === 'ko') setTimeout(() => app.match === m && m.state.phase !== 'fight' && hud.banner(e.who === m.side ? 'Your light is out' : 'Knockout', '', 2200), m.online ? 200 : 0);
    else if (e.k === 'time') hud.banner('Time', m.state.winner < 0 ? 'Even' : m.state.winner === m.side ? 'You had more health left' : 'They had more health left', 2200);
    else if (e.k === 'match') setTimeout(() => app.match === m && showResult(), 900);
  }
}
function showResult() {
  const m = app.match, s = m.state, w = s.matchWinner; if (!app.over) sound.play(w === m.side ? 'win' : 'lose');
  app.over = true; input.enabled = false; input.unlock(); showFight(false);
  menus.result({ won: w === m.side, draw: w < 0, name: w < 0 ? '' : FIGHTERS[s.f[w].id].name, score: RULES.roundsToWin < 2 ? (s.f.some(f => f.hp < 1) ? 'by knockout' : 'with more health left') : `${Math.max(s.f[0].wins, s.f[1].wins)} rounds to ${Math.min(s.f[0].wins, s.f[1].wins)}`, online: m.online, waiting: app.lobby?.ready, theirAgain: app.lobby?.theirReady });
}

// ---- Rooms: each side says what it picked and whether it is ready; the host starts the fight.
let early = [];
const hooks = {
  onCode: code => { app.lobby.code = code; app.lobby.link = location.protocol.startsWith('http') && !local; goSelect(); },
  onOpen: room => { app.lobby.open = true; room.send({ t: 'pick', id: app.pick, ready: false }); if (app.screen !== 'select') goSelect(); else drawSelect(); sound.play('gong'); },
  onMessage: m => {
    const L = app.lobby; if (!L) return;
    if (m.t === 'i') { if (app.match?.receive) app.match.receive(m); else if (early.length < 300) early.push(m); }
    else if (m.t === 'pick') { if (!FIGHTERS[m.id]) return; L.theirPick = m.id; L.theirReady = !!m.ready; if (app.over) showResult(); else if (app.screen === 'select' && !app.busy) drawSelect(); hostStart(); }
    else if (m.t === 'start' && app.room.side === 1 && FIGHTERS[m.a] && FIGHTERS[m.b]) netMatch(m);
    else if (m.t === 'split' && app.match) desync();
  },
  onLink: up => { const L = app.lobby; if (!L || L.open || !L.code || app.room?.side) return; L.offline = !up; if (app.screen === 'select') drawSelect(); },
  onNote: text => menus.notice(text),
  onClose: why => { app.room = null; goTitle(why); }, onError: why => { app.room = null; goTitle(why); },
};
function openRoom(make) { app.lobby = { code: '', open: false, ready: false, theirPick: '', theirReady: false }; app.room = make(); }
const sendPick = () => app.room?.send({ t: 'pick', id: app.pick, ready: app.lobby.ready });
function hostStart() { const L = app.lobby; if (app.room?.side !== 0 || !L.ready || !L.theirReady || app.busy) return; const m = { t: 'start', a: app.pick, b: L.theirPick, nonce: (Math.random() * 1e9) | 0 }; app.room.send(m); netMatch(m); }
function netMatch({ a, b, nonce }) {
  const side = app.room.side; app.lobby.ready = app.lobby.theirReady = false; endMatch(); early = [];
  startMatch(() => new NetMatch({ a, b, side, nonce, send: m => app.room?.fast(m), onEvents, onCancel: k => stage.cancel(k), onDesync: () => { app.room?.send({ t: 'split' }); desync(); } }), a, b);
}
function desync() { if (!app.match) return; goSelect(); sendPick(); menus.notice('The two games fell out of step, so the fight was stopped. Press Ready to start again.'); }

// ---- Menu actions
const actions = {
  bot: () => { app.lobby = null; goSelect(); },
  host: () => { menus.busy('Opening a room'); openRoom(() => hostRoom(hooks, local)); },
  join: code => { const c = cleanCode(String(code ?? '')); if (!local && c.length !== 5) return menus.notice('Room codes have 5 letters or numbers.'); menus.busy('Joining the room'); openRoom(() => joinRoom(c, hooks, local)); app.lobby.code = c; },
  pick: id => { app.pick = id; remember(); stage.preview([id]); if (app.lobby) { app.lobby.ready = false; sendPick(); } drawSelect(); },
  foe: id => { app.foe = id; remember(); }, speed: v => { app.speed = input.speed = Number(v); remember(); }, level: v => { app.level = Number(v); remember(); drawSelect(); },
  fight: botMatch, ready: () => { app.lobby.ready = !app.lobby.ready; sendPick(); drawSelect(); hostStart(); },
  copy: async () => { const L = app.lobby, text = L.link ? `${location.origin}${location.pathname}#room=${L.code}` : L.code; try { await navigator.clipboard.writeText(text); menus.notice(L.link ? 'Link copied.' : 'Code copied.'); } catch { menus.notice(`Your room code is ${L.code}.`); } },
  again: () => { if (!app.match.online) return startMatch(() => new BotMatch({ a: app.pick, b: app.lastFoe, level: app.level, seed: (Math.random() * 1e6) | 0, onEvents }), app.pick, app.lastFoe); app.lobby.ready = true; sendPick(); showResult(); hostStart(); },
  change: () => { goSelect(); if (app.lobby) { app.lobby.ready = false; sendPick(); } },
  leave: () => goTitle(), resume: () => pause(false), mute: () => { sound.muted = !sound.muted; app.screen === 'fight' ? pause(true) : goTitle(); },
  controls: () => menus.controls(), closeControls: () => app.screen === 'fight' ? pause(true) : goTitle(),
};
const menus = new Menus(ui, (what, v) => { sound.unlock(); if (what !== 'speed') sound.play('click'); if (['fight', 'ready', 'again', 'resume'].includes(what)) fillScreen(); actions[what]?.(v); });
function pause(on) { if (!app.match || app.over) return; app.paused = on; input.enabled = !on; touch.show(!on); if (on) { input.unlock(); menus.pause(app.match.online, sound.muted, app.speed); } else { menus.hide(); input.lock(); app.last = performance.now(); } }
input.onEscape = () => { if (app.screen === 'fight' && !app.over) pause(!app.paused); else if (app.screen === 'select' && !app.busy) goTitle(); };
touch.onPause = () => pause(true); hud.onStuck = on => touch.box.classList.toggle('stuck', on);
input.onUnlock = () => pause(true); input.onFind = () => { if (app.match) input.lookAt(toFoe()); };
addEventListener('pointerdown', () => sound.unlock()); addEventListener('keydown', () => sound.unlock());
document.addEventListener('visibilitychange', () => { if (document.hidden && app.match && !app.match.online && !app.over) pause(true); });

// ---- Loop
function run(now) {
  const dt = Math.min(0.1, (now - app.last) / 1000), m = app.match; app.last = now;
  if (m && (!app.paused || m.online)) {
    app.carry = Math.min(app.carry + dt, TICK * 6);
    while (app.carry >= TICK) { app.carry -= TICK; if (!m.tick(input.read())) { app.carry = 0; break; } if (app.match !== m) return dt; }
  }
  return dt;
}
function edgeOf(m) {
  if (m.state.phase !== 'fight') return '';
  const v = stage.shown[1 - m.side].pos, p = stage.project(v.clone().setY(1.1));
  if (p && p[0] > 0 && p[0] < stage.w) return '';
  const me = stage.shown[m.side].pos, { yaw } = input.aim; return -(v.x - me.x) * Math.cos(yaw) + (v.z - me.z) * Math.sin(yaw) > 0 ? 'r' : 'l';
}
let hudWait = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = run(now), m = app.match, held = app.paused && m && !m.online;
  if (held) return stage.render();
  input.update(dt);
  stage.update(dt, { mode: m ? 'fight' : app.screen === 'select' ? 'select' : 'title', state: m?.state, side: m?.side, aim: input.aim, alpha: app.carry / TICK, frozen: !!m && m.state.freeze > 0 });
  // Phones refresh the fight display every other frame; changing the page costs them as much as the effects do.
  if (m && (!device.touch || (hudWait = hudWait ? 0 : dt) === 0)) { const lag = m.online && m.stalled > 20; hud.update(m.state, m.side, device.touch ? dt * 2 : dt, m.online ? (lag ? 'Waiting for the other player' : `${Math.round(app.room?.rtt ?? 0)} ms`) : ''); hud.locate(edgeOf(m)); }
  stage.render();
}
// Browsers stop drawing hidden tabs; a worker's timer keeps an online fight in step for the other player.
const clock = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 16)'], { type: 'text/javascript' })));
clock.onmessage = () => { if (document.hidden && app.match?.online) run(performance.now()); };

const bar = document.querySelector('#load i');
stage.manager.onProgress = (_u, n, all) => bar.style.setProperty('--v', n / all * 0.8);
async function boot() {
  const ready = new Promise(r => { stage.manager.onLoad = r; setTimeout(r, 15000); });
  stage.preview(['wick', 'hour']); for (const id of ['guardSpark', 'hitFire', 'wickFlare', 'wickRing', 'mothVeil', 'bellToll']) stage.fx.prepare(id); // Between them these use every sprite sheet.
  await ready; await stage.warm(); bar.style.setProperty('--v', 1);
  goTitle(); app.last = performance.now(); requestAnimationFrame(frame); $('load').classList.add('done');
}
boot().catch(e => { console.error(e); document.querySelector('#load .track').replaceWith(Object.assign(document.createElement('p'), { textContent: 'The game could not start. It needs a browser with WebGL 2, such as current Chrome, Edge or Firefox.' })); });
window.__game = { app, stage, input, actions, RULES };
