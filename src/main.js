// Wires the parts together: menus choose, a match ticks at 60 Hz, the stage and HUD draw it.
// URL: #room=CODE opens the join box filled in · #relay=... offers to save a relay login (see net/relay.js) · ?local=1 plays rooms between two tabs · ?lag=ms adds delay there.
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
import { Finder } from './net/directory.js';
import { AutoMatch } from './net/automatch.js';
import { relayInLink, relayOn, saveRelay } from './net/relay.js';
import { ReplayMatch, cleanName, parse } from './game/replay.js';
import { rate, GOOD } from './game/interest.js';
import { signIn, upload } from './net/youtube.js';
import { YOUTUBE } from './data/youtube.js';
import { BUILD } from './data/network.js';
import { matches } from './game/library.js';
import { WatchBar } from './ui/watchbar.js';
import { film, canFilm } from './video/film.js';
import { FIGHTERS, ORDER, RULES } from './data/fighters.js';

const $ = id => document.getElementById(id), ui = $('ui'), local = new URLSearchParams(location.search).has('local'), TICK = 1 / 60;
const stage = new Stage($('view'), device.touch), hud = new Hud(ui), sound = new Sound(), input = new Input(stage.renderer.domElement), touch = new Touch(ui);
const saved = (() => { try { return JSON.parse(localStorage.getItem('lanternfall-choice')) ?? {}; } catch { return {}; } })();
const app = { name: cleanName(saved.name), watch: null, filming: null, saved: '', screen: 'title', match: null, paused: false, pick: FIGHTERS[saved.pick] ? saved.pick : 'hour', foe: FIGHTERS[saved.foe] ? saved.foe : '', level: saved.level ?? 1, speed: saved.speed ?? 1, listed: saved.listed ?? true, find: false, finder: null, room: null, lobby: null, carry: 0, last: performance.now(), over: false, busy: false };
const remember = () => { try { localStorage.setItem('lanternfall-choice', JSON.stringify({ name: app.name, pick: app.pick, foe: app.foe, level: app.level, speed: app.speed, listed: app.listed })); } catch {} };
input.speed = app.speed;
/** Where the opponent is from here, as a camera angle. */
const toFoe = () => { const m = app.match, a = m.state.f[m.side], b = m.state.f[1 - m.side]; return Math.atan2(b.x - a.x, b.z - a.z); };

stage.onNumber = (at, dmg, o) => hud.number(stage.project(at), dmg, { ...o, mine: app.match && o.who === app.match.side });
stage.onCall = (text, who, kind) => hud.call(text, who === app.match?.side, kind);
stage.onSound = (n, o) => sound.play(n, o);
stage.onFlash = (color, a) => { const f = $('flash'); f.style.background = color; f.animate([{ opacity: Math.min(0.35, a * 1.4) }, { opacity: 0 }], { duration: 220 }); };

// ---- Screens
function goTitle(notice) {
  app.filming?.abort(); app.sending?.abort(); dropReels();
  endMatch(); stopLooking(); app.room?.close(); app.room = null; app.lobby = null; app.find = false; app.screen = 'title'; stage.preview(['wick', 'hour']); menus.title({ code: cleanCode(new URLSearchParams(location.hash.slice(1)).get('room') ?? ''), muted: sound.muted, relay: relayOn(), name: app.name }); menus.notice(notice ?? ''); if (!app.name) actions.rename();
}
const drawSelect = () => menus.select({ pick: app.pick, foe: app.foe, level: app.level, find: app.find, room: app.lobby });
function goSelect() { endMatch(); stopLooking(); app.screen = 'select'; stage.preview([app.pick]); drawSelect(); }
function endMatch() { app.match = null; app.watch = null; bar.hide(); app.saved = ''; app.paused = false; app.over = false; input.enabled = false; input.unlock(); showFight(false); }
/** One tick of input for the player on this machine. */
function inputNow(m) {
  if (!device.touch) return input.read();
  const me = m.state.f[m.side], foe = m.state.f[1 - m.side], d = FIGHTERS[me.id];
  return touch.read({ foe: toFoe(), dist: Math.hypot(foe.x - me.x, foe.z - me.z), reach: d.lightRange ? d.lightRange * 0.85 : 2.4, acting: me.act in d.moves }) | input.buttons();
}
/** The held skill as an arrow on the floor. */
function aimed(m) { const a = device.touch && touch.aiming; return a ? { yaw: a.yaw ?? toFoe(), length: Math.min(10, Math.max(3, FIGHTERS[m.state.f[m.side].id].bot?.[a.key] ?? 6)) } : null; }
function showFight(on) { hud.show(on); touch.show(on); }

async function startMatch(make, a, b) {
  if (app.busy) return;
  app.busy = true; menus.busy('Lighting the lanterns'); const room = app.room;
  await new Promise(r => setTimeout(r, 30)); await stage.cast(a, b);
  app.busy = false; if (app.room !== room) return; // The player left or the room closed while shaders compiled.
  app.match = make(); app.screen = 'fight'; app.paused = false; app.over = false; app.carry = 0; app.last = performance.now();
  menus.hide(); hud.begin(app.match.state, app.match.side, app.match.names); showFight(true); hud.banner(RULES.roundsToWin < 2 ? 'Ready' : 'Round 1', app.match.names.join(' against '), 1900); sound.play('gong'); input.enabled = true; input.read(); faceFoe(); input.lock(); document.activeElement?.blur();
  for (const m of early.splice(0)) app.match.receive?.(m);
}
function faceFoe() { const yaw = toFoe(); input.lookAt(yaw, true); touch.view = yaw; }
function botMatch() { const b = app.foe || ORDER.filter(id => id !== app.pick)[Math.floor(Math.random() * (ORDER.length - 1))]; app.lastFoe = b; startMatch(() => new BotMatch({ a: app.pick, b, name: app.name, level: app.level, seed: (Math.random() * 1e6) | 0, onEvents }), app.pick, b); }

function onEvents(events) {
  const m = app.match; if (!m) return;
  stage.handle(events, m.state);
  for (const e of events) {
    if (e.k === 'ult') hud.ult(e.name, FIGHTERS[m.state.f[e.who].id].color, e.who === m.side);
    else if (e.k === 'go') { hud.banner('Fight', '', 650); sound.play('gong'); }
    else if (e.k === 'round') { faceFoe(); hud.banner(`Round ${e.round}`, '', 1500); sound.play('gong'); }
    else if (e.k === 'turn') { if (e.who === m.side) input.lookAt(toFoe()); }
    // Online, a guessed knockout can still be taken back for the next few ticks, so it is announced once it is certain.
    else if (m.replay && e.k === 'ko') hud.banner('Knockout', '', 2200);
    else if (m.replay && e.k === 'time') hud.banner('Time', '', 2200);
    else if (m.replay && e.k === 'match') { hud.banner(e.winner < 0 ? 'A draw' : `${m.names[e.winner]} wins`, '', 4000); if (e.winner >= 0) sound.play('win'); }
    else if (e.k === 'ko') setTimeout(() => app.match === m && m.state.phase !== 'fight' && hud.banner(e.who === m.side ? 'Your light is out' : 'Knockout', '', 2200), m.online ? 200 : 0);
    else if (e.k === 'time') hud.banner('Time', m.state.winner < 0 ? 'Even' : m.state.winner === m.side ? 'You had more health left' : 'They had more health left', 2200);
    else if (e.k === 'match') setTimeout(() => app.match === m && showResult(), 900);
  }
}
/** Every finished match goes into the library. Online, the last inputs need a moment to be confirmed by both sides. */
async function keep(m) {
  if (m.kept) return; m.kept = true; let rec = m.recorder.finish(); if (!rec) { await new Promise(r => setTimeout(r, 1200)); rec = m.recorder.finish(); }
  if (!rec) return; const id = await matches.add(rec).catch(() => ''); if (app.match === m && app.over) { app.saved = id; showResult(); }
}
function showResult() {
  keep(app.match); const m = app.match, s = m.state, w = s.matchWinner; if (!app.over) sound.play(w === m.side ? 'win' : 'lose');
  app.over = true; input.enabled = false; input.unlock(); showFight(false);
  menus.result({ won: w === m.side, draw: w < 0, saved: app.saved, name: w < 0 ? '' : m.names[w], score: RULES.roundsToWin < 2 ? (s.f.some(f => f.hp < 1) ? 'by knockout' : 'with more health left') : `${Math.max(s.f[0].wins, s.f[1].wins)} rounds to ${Math.min(s.f[0].wins, s.f[1].wins)}`, online: m.online, auto: app.lobby?.auto, waiting: app.lobby?.ready, theirAgain: app.lobby?.theirReady });
}

// ---- Rooms: each side says what it picked and whether it is ready; the host starts the fight.
let early = [];
const hooks = {
  onCode: code => { app.lobby.code = code; app.lobby.link = location.protocol.startsWith('http') && !local; goSelect(); },
  onOpen: room => { app.lobby.open = true; room.send({ t: 'pick', id: app.pick, ready: app.lobby.ready, name: app.name }); if (app.screen !== 'select') goSelect(); else drawSelect(); sound.play('gong'); },
  onMessage: m => {
    const L = app.lobby; if (!L) return;
    if (m.t === 'i') { if (app.match?.receive) app.match.receive(m); else if (early.length < 300) early.push(m); }
    else if (m.t === 'pick') { if (!FIGHTERS[m.id]) return; L.theirPick = m.id; L.theirName = cleanName(m.name) || 'Opponent'; L.theirReady = !!m.ready; if (app.over) showResult(); else if (app.screen === 'select' && !app.busy) drawSelect(); hostStart(); }
    else if (m.t === 'start' && app.room.side === 1 && FIGHTERS[m.a] && FIGHTERS[m.b]) netMatch(m);
    else if (m.t === 'split' && app.match) desync();
  },
  onLink: up => { const L = app.lobby; if (!L || L.open || !L.code || app.room?.side) return; L.offline = !up; if (app.screen === 'select') drawSelect(); },
  onNote: text => menus.notice(text),
  onAsk: wrong => { app.screen = 'password'; menus.password(app.lobby.code, wrong); },
  onClose: why => dropped(why), onError: why => dropped(why),
};
/** The room is gone. Someone who was matched automatically goes back to where they can look for the next opponent. */
function dropped(why) { const auto = app.lobby?.auto; app.room = null; if (app.watch) { app.lobby = null; return menus.notice(why); } if (!auto) return goTitle(why); app.lobby = null; app.find = true; goSelect(); menus.notice(why); }
const newLobby = more => ({ code: '', open: false, ready: false, theirPick: '', theirReady: false, ...more });
function openRoom(make, more) { stopLooking(); app.lobby = newLobby(more); app.room = make(); }
function stopLooking() { app.finder?.close(); app.finder = null; clearInterval(app.clock); }
/** Until two players are together the search itself stands in for the room, so leaving works the same way. */
function search() {
  stopLooking(); early = []; app.lobby = null; app.find = true; app.screen = 'search'; const since = Date.now(), tell = () => menus.searching((Date.now() - since) / 1000); tell(); app.clock = setInterval(tell, 1000);
  app.room = new AutoMatch({
    hooks, find: (f, own) => new Finder(f, own), host: h => hostRoom(h, { listed: true, auto: true}), join: (code, h) => joinRoom(code, h, { tries: 1 }),
    onRoom: room => { app.room = room; app.lobby = newLobby({ code: room.code, auto: true, ready: true }); hooks.onOpen(room); },
    onError: why => { app.room = null; goSelect(); menus.notice(why); },
  });
}
const sendPick = () => app.room?.send({ t: 'pick', id: app.pick, ready: app.lobby.ready, name: app.name });
function hostStart() { const L = app.lobby; if (app.room?.side !== 0 || !L.ready || !L.theirReady || app.busy) return; const m = { t: 'start', a: app.pick, b: L.theirPick, nonce: (Math.random() * 1e9) | 0 }; app.room.send(m); netMatch(m); }
function netMatch({ a, b, nonce }) {
  const side = app.room.side, names = [app.name, app.lobby.theirName || 'Opponent']; if (side) names.reverse(); app.lobby.ready = app.lobby.theirReady = false; endMatch(); early = [];
  startMatch(() => new NetMatch({ a, b, names, side, nonce, send: m => app.room?.fast(m), onEvents, onCancel: k => stage.cancel(k), onDesync: () => { app.room?.send({ t: 'split' }); desync(); } }), a, b);
}
function desync() { if (!app.match) return; goSelect(); sendPick(); menus.notice('The two games fell out of step, so the fight was stopped. Press Ready to start again.'); }

// ---- Replays and videos
const rated = r => { if (r.rules === RULES.version && r.rate?.v !== BUILD) try { r.rate = { ...rate(r), v: BUILD }; matches.mark(r.id, { rate: r.rate }).catch(() => {}); } catch { r.rate = null; } return r; };
async function goReplays() {
  if (app.screen !== 'replays') menus.replays(null); app.screen = 'replays'; const list = (await matches.list().catch(() => [])).map(rated); if (app.best) list.sort((x, y) => (y.rate?.score ?? -1) - (x.rate?.score ?? -1));
  if (app.screen === 'replays') menus.replays(list, RULES.version, { best: app.best, good: GOOD });
}
function dropReels() { for (const r of app.reels ?? []) { URL.revokeObjectURL(r.url); if (r.still) URL.revokeObjectURL(r.still); } app.reels = []; }
/** Off the result screen and out of "ready", so an opponent can't start a fight in the middle of a replay. */
function putAside(rec) { stopLooking(); if (app.lobby) { app.lobby.ready = false; sendPick(); } endMatch(); const hero = rate(rec).hero; app.watch = { rec, view: hero, speed: 1 }; }
const load = async id => ({ ...parse(JSON.stringify(await matches.get(id))), id });
// The time keeps two matches of one evening apart.
const fileName = (r, end) => `Lanternfall ${r.names.join(' vs ')} ${new Date(new Date(r.at) - new Date(r.at).getTimezoneOffset() * 6e4).toISOString().slice(0, 19).replace('T', ' ').replaceAll(':', '.')}.${end}`.replace(/[\\/:*?"<>|]/g, '');
function download(url, name) { const a = Object.assign(document.createElement('a'), { href: url, download: name }); document.body.append(a); a.click(); a.remove(); }
async function watch(rec) {
  putAside(rec); const w = app.watch; app.screen = 'watch'; menus.busy('Opening the replay'); await new Promise(r => setTimeout(r, 30)); await stage.cast(rec.a, rec.b); if (app.watch !== w) return;
  app.match = new ReplayMatch(rec, w.view, onEvents); app.carry = 0; app.last = performance.now(); menus.hide(); hud.begin(app.match.state, app.match.side, rec.names, true); hud.show(true); hud.banner('Replay', rec.names.join(' against '), 1900); bar.show(rec.names); document.activeElement?.blur();
}
const bar = new WatchBar(ui, (what, v) => {
  const w = app.watch, m = app.match; if (!w || !m) return; sound.unlock();
  if (what === 'hold') { if (m.state.tick >= m.length + 60) bar.on('seek', 0); app.paused = !app.paused; } else if (what === 'speed') w.speed = { 1: 2, 2: 0.25, 0.25: 0.5, 0.5: 1 }[w.speed]; else if (what === 'view') { w.view = v === 'arena' ? v : Number(v); m.side = Number(v) || 0; stage.rig.reset(); hud.begin(m.state, m.side, m.names, true); }
  else if (what === 'seek') { m.seek(v); stage.clear(); hud.begin(m.state, m.side, m.names, true); } else if (what === 'film') actions.film(w.rec); else actions.unwatch();
});
/** Films matches one after another. jobs: [{rec, size, view}]. A long session keeps the computer awake. */
async function shoot(jobs) {
  const w = app.watch, stop = app.filming = new AbortController(); app.screen = 'film'; dropReels(); menus.filming(0); endMatch(); app.watch = w; let held; try { held = await navigator.wakeLock?.request('screen'); } catch {}
  const note = i => jobs.length > 1 ? `Video ${i + 1} of ${jobs.length}` : '';
  try {
    for (const [i, { rec, size, view }] of jobs.entries()) {
      const q = rate(rec), v = view === 'arena' ? view : Number(view ?? q.hero), seen = v === 'arena' ? 'the ringside' : rec.names[v], r = await film({ stage, record: rec, size: size.split('x').map(Number), view: v, peak: q.peak, signal: stop.signal, onProgress: p => { if (app.filming === stop) menus.filming(p, note(i)); } });
      const file = fileName(rec, 'mp4'), reel = { file, id: rec.id, blob: r.blob, pic: r.still, title: q.title, text: q.text.replace(`Seen from ${rec.names[q.hero]}'s side.`, v === 'arena' ? 'Seen from the ringside.' : `Seen from ${seen}'s side.`), url: URL.createObjectURL(r.blob), still: r.still && URL.createObjectURL(r.still), mb: Math.max(1, Math.round(r.blob.size / 1e6)) };
      app.reels.push(reel); app.filmed = r; download(reel.url, file); if (rec.id) await matches.mark(rec.id, { filmed: true }).catch(() => {});
    }
  } catch (e) { if (e.name !== 'AbortError') { console.error(e); if (!app.reels.length) { app.filming = null; actions.unwatch(); } menus.notice(`${app.reels.length ? 'One video' : 'The video'} could not be made. ${e.message}`); } }
  finally { const mine = app.filming === stop; if (mine) app.filming = null; app.last = performance.now(); held?.release().catch(() => {}); if (mine && app.reels.length) showReels(); }
}
app.yt = { ...YOUTUBE };
const showReels = more => menus.filmed(app.reels, { direct: !!app.yt.id && location.protocol !== 'file:', privacy: app.privacy, ...more });
/** Sends every video that isn't on YouTube yet, one after another. */
async function send({ privacy }) {
  if (app.sending) return; const stop = app.sending = new AbortController(), reels = app.reels, here = () => app.sending === stop && app.reels === reels; app.privacy = privacy; let held;
  const entry = signIn(app.yt, stop.signal); for (const r of reels) r.fail = ''; showReels({ busy: true }); const first = reels.findIndex(r => !r.up); menus.sending(first, 'Waiting for the Google sign-in window');
  try {
    const token = await entry; try { held = await navigator.wakeLock?.request('screen'); } catch {}
    for (const [i, r] of reels.entries()) {
      if (r.up) continue; menus.sending(i, 'Uploading');
      try { r.up = await upload(app.yt, token, { blob: r.blob, still: r.pic, title: r.title, text: r.text, privacy }, { signal: stop.signal, onProgress: p => here() && menus.sending(i, p < 1 ? `Uploading, ${Math.floor(p * 100)}%` : 'YouTube is taking it in') }); } catch (e) { r.fail = e.name === 'AbortError' ? '' : e.message; throw e; }
      if (r.id) await matches.mark(r.id, { youtube: r.up.id }).catch(() => {}); if (here()) showReels({ busy: true });
    }
    menus.notice(reels.length > 1 ? 'All videos are on YouTube.' : 'The video is on YouTube.');
  } catch (e) { if (e.name !== 'AbortError') { console.error(e); menus.notice(e.message); } }
  finally { held?.release().catch(() => {}); const mine = here(); if (app.sending === stop) app.sending = null; if (mine) showReels(); }
}
const copy = async (text, said) => { try { await navigator.clipboard.writeText(text); menus.notice(said); } catch { menus.notice('This browser blocked copying.'); } };

// ---- Menu actions
const actions = {
  bot: () => { app.lobby = null; app.find = false; goSelect(); }, find: () => { app.lobby = null; app.find = true; goSelect(); }, search,
  stopFind: () => { app.room?.close(); app.room = null; goSelect(); }, next: () => { app.room?.close(); app.room = null; endMatch(); stage.preview([app.pick]); search(); },
  host: () => { stopLooking(); app.screen = 'create'; menus.create({ listed: app.listed }); },
  make: ({ listed, password } = {}) => { app.listed = !!listed; remember(); const how = { listed: app.listed, password: (password ?? '').trim() }; menus.busy('Opening a room'); openRoom(() => hostRoom(hooks, { local, ...how}), how); },
  rooms: () => { stopLooking(); app.screen = 'rooms'; menus.rooms(null); app.finder = new Finder((list, ready, error) => ready && app.screen === 'rooms' && menus.rooms(list, error)); },
  enter: code => actions.join({ code }), key: ({ password }) => { menus.busy('Checking the password'); app.room?.answer((password ?? '').trim()); },
  relayYes: () => { const ok = saveRelay(app.relay); goTitle(ok ? 'Relay saved in this browser.' : 'This browser doesn\'t let pages save anything, so the relay can\'t be kept.'); },
  join: ({ code } = {}) => { const c = cleanCode(String(code ?? '')); if (!local && c.length !== 5) return menus.notice('Room codes have 5 letters or numbers.'); menus.busy('Joining the room'); app.screen = 'join'; openRoom(() => joinRoom(c, hooks, { local })); app.lobby.code = c; },
  pick: id => { app.pick = id; remember(); stage.preview([id]); if (app.lobby) { app.lobby.ready = false; sendPick(); } drawSelect(); },
  foe: id => { app.foe = id; remember(); }, speed: v => { app.speed = input.speed = Number(v); remember(); }, level: v => { app.level = Number(v); remember(); drawSelect(); },
  fight: botMatch, ready: () => { app.lobby.ready = !app.lobby.ready; sendPick(); drawSelect(); hostStart(); },
  copy: async () => { const L = app.lobby, text = L.link ? `${location.origin}${location.pathname}#room=${L.code}` : L.code; try { await navigator.clipboard.writeText(text); menus.notice((L.link ? 'Link copied.' : 'Code copied.') + (L.password ? ' Tell them the password too.' : '')); } catch { menus.notice(`Your room code is ${L.code}.`); } },
  again: () => { if (!app.match.online) return startMatch(() => new BotMatch({ a: app.pick, b: app.lastFoe, name: app.name, level: app.level, seed: (Math.random() * 1e6) | 0, onEvents }), app.pick, app.lastFoe); app.lobby.ready = true; sendPick(); showResult(); hostStart(); },
  change: () => { goSelect(); if (app.lobby) { app.lobby.ready = false; sendPick(); } },
  leave: () => goTitle(),
  rename: () => { app.screen = 'name'; menus.name({ name: app.name, first: !app.name }); }, named: ({ name }) => { const n = cleanName(name); if (!n) return menus.notice('Type a nickname with at least one letter or number.'); app.name = n; remember(); goTitle(); },
  replays: goReplays, forget: async id => { await matches.remove(id); goReplays(); }, share: async id => { const r = await matches.get(id), url = URL.createObjectURL(new Blob([JSON.stringify(r)], { type: 'application/json' })); download(url, fileName(r, 'lanternfall')); setTimeout(() => URL.revokeObjectURL(url), 5000); },
  open: async files => {
    let ok = 0, bad = ''; for (const f of [files].flat()) try { if (f.size > 5e6) throw new Error('That is not a Lanternfall match file.'); await matches.add(parse(await f.text())); ok++; } catch (e) { bad = `${f.name}: ${e.message}`; }
    await goReplays(); menus.notice([ok && `${ok === 1 ? 'Match' : `${ok} matches`} added.`, bad].filter(Boolean).join(' '));
  },
  sort: v => { app.best = v === 'best'; goReplays(); }, roll: ({ size, view }) => shoot([{ rec: app.watch.rec, size, view }]),
  batch: async () => {
    const why = canFilm(); if (why) return menus.notice(why); const best = (await matches.list()).map(rated).filter(r => r.rate?.score >= GOOD && !r.filmed).sort((x, y) => y.rate.score - x.rate.score).slice(0, 5); if (!best.length) return;
    const recs = await Promise.all(best.map(r => load(r.id))); putAside(recs[0]); shoot(recs.map(rec => ({ rec, size: '1920x1080' })));
  },
  upload: send, stopUpload: () => app.sending?.abort(),
  copyTitle: i => copy(app.reels[i].title, 'Title copied.'), copyText: i => copy(app.reels[i].text, 'Description copied.'),
  watch: async id => { try { await watch(await load(id)); } catch (e) { console.error(e); menus.notice(e.message); } },
  film: async which => { try { const rec = typeof which === 'string' ? await load(which) : which; putAside(rec); app.screen = 'film'; stage.preview([rec.a, rec.b]); menus.film({ names: rec.names, hero: rate(rec).hero, why: canFilm() }); } catch (e) { menus.notice(e.message); } },
  unwatch: () => { app.filming?.abort(); app.filming = null; app.sending?.abort(); dropReels(); endMatch(); stage.preview([app.pick]); if (app.lobby?.open) goSelect(); else goReplays(); }, resume: () => pause(false), mute: () => { sound.muted = !sound.muted; app.screen === 'fight' ? pause(true) : goTitle(); },
  controls: () => menus.controls(), closeControls: () => app.screen === 'fight' ? pause(true) : goTitle(),
};
const menus = new Menus(ui, (what, v) => { sound.unlock(); if (what !== 'speed') sound.play('click'); if (['fight', 'ready', 'again', 'resume', 'search', 'next'].includes(what)) fillScreen(); actions[what]?.(v); });
function pause(on) { if (!app.match || app.match.replay || app.over) return; app.paused = on; input.enabled = !on; touch.show(!on); if (on) { input.unlock(); menus.pause(app.match.online, sound.muted, app.speed); } else { menus.hide(); input.lock(); app.last = performance.now(); } }
input.onEscape = () => { if (app.screen === 'name' && !app.name) return; if (['watch', 'film'].includes(app.screen)) return actions.unwatch(); if (app.screen === 'fight' && !app.over) pause(!app.paused); else if (app.screen === 'search') actions.stopFind(); else if (!['fight', 'title'].includes(app.screen) && !app.busy) goTitle(); };
touch.onPause = () => pause(true); device.onChange = on => { stage.rig.reset(); if (on) { input.unlock(); touch.view = input.aim.yaw; } else touch.clear(); }; hud.onStuck = on => touch.box.classList.toggle('stuck', on);
input.onUnlock = () => { if (!device.touch) pause(true); }; input.onFind = () => { if (app.match) input.lookAt(toFoe()); };
addEventListener('pointerdown', () => sound.unlock()); addEventListener('keydown', () => sound.unlock());
document.addEventListener('visibilitychange', () => { if (document.hidden && app.match && !app.match.online && !app.over) pause(true); });

// ---- Loop
function run(now) {
  const dt = Math.min(0.1, (now - app.last) / 1000), m = app.match; app.last = now;
  if (m && (!app.paused || m.online)) {
    app.carry = Math.min(app.carry + dt * (app.watch?.speed ?? 1), TICK * 6);
    while (app.carry >= TICK) { app.carry -= TICK; if (!m.tick(m.replay ? 0 : inputNow(m))) { app.carry = 0; break; } if (app.match !== m) return dt; }
  }
  return dt;
}
function edgeOf(m) {
  if (m.state.phase !== 'fight') return '';
  const v = stage.shown[1 - m.side].pos, p = stage.project(v.clone().setY(1.1));
  if (p && p[0] > 0 && p[0] < stage.w) return '';
  const me = stage.shown[m.side].pos, yaw = device.touch ? touch.view : input.aim.yaw; return -(v.x - me.x) * Math.cos(yaw) + (v.z - me.z) * Math.sin(yaw) > 0 ? 'r' : 'l';
}
let hudWait = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (app.filming) return; // The video maker has the stage.
  let dt = run(now); const m = app.match, w = m?.replay && app.watch, held = app.paused && m && !m.online && !w; if (w) { dt = app.paused ? 0 : dt * w.speed; bar.update(m.state.tick, m.length, app.paused, w.speed, w.view); }
  if (held) return stage.render();
  input.update(dt);
  stage.update(dt, { mode: m ? 'fight' : ['select', 'search'].includes(app.screen) ? 'select' : 'title', state: m?.state, side: m?.side, aim: w ? { yaw: m.yawOf(m.side), pitch: 0.2 } : input.aim, high: device.touch && !w ? touch.view : null, wide: w && w.view === 'arena', clear: w && w.view !== 'arena', arrow: m && !w && !app.over ? aimed(m) : null, alpha: app.carry / TICK, frozen: !!m && m.state.freeze > 0 });
  // Phones refresh the fight display every other frame; changing the page costs them as much as the effects do.
  if (m && (!device.touch || (hudWait = hudWait ? 0 : dt) === 0)) { const lag = m.online && m.stalled > 20; hud.update(m.state, m.side, device.touch ? dt * 2 : dt, m.online ? (lag ? 'Waiting for the other player' : `${Math.round(app.room?.rtt ?? 0)} ms`) : ''); hud.locate(w ? '' : edgeOf(m)); }
  stage.render();
}
// Browsers stop drawing hidden tabs; a worker's timer keeps an online fight in step for the other player.
const clock = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 16)'], { type: 'text/javascript' })));
clock.onmessage = () => { if (document.hidden && app.match?.online) run(performance.now()); };

const lit = document.querySelector('#load i');
stage.manager.onProgress = (_u, n, all) => lit.style.setProperty('--v', n / all * 0.8);
async function boot() {
  const ready = new Promise(r => { stage.manager.onLoad = r; setTimeout(r, 15000); });
  stage.preview(['wick', 'hour']); for (const id of ['guardSpark', 'hitFire', 'wickFlare', 'wickRing', 'mothVeil', 'bellToll']) stage.fx.prepare(id); // Between them these use every sprite sheet.
  await ready; await stage.warm(); lit.style.setProperty('--v', 1);
  goTitle(); app.relay = relayInLink(location.hash);
  if (/[#&]relay=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search); // The login must not stay in the address bar.
  if (app.relay) { app.screen = 'relay'; menus.relay(app.relay.server); }
  app.last = performance.now(); requestAnimationFrame(frame); $('load').classList.add('done');
}
boot().catch(e => { console.error(e); document.querySelector('#load .track').replaceWith(Object.assign(document.createElement('p'), { textContent: 'The game could not start. It needs a browser with WebGL 2, such as current Chrome, Edge or Firefox.' })); });
window.__game = { app, stage, input, touch, actions, RULES };
