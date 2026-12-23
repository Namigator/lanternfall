// The servers that help two computers connect. A relay carries the match when both networks are strict; one player having it is enough.
// Its login is in the website (from the repo secret RELAY_JSON, the owner's choice) but never in the repo. It comes from relay.json in
// a build with `--mode relay`, or, for a page built without it, from a private
// link, #relay=<base64 of {server, username, password}>, which saves it in that browser only. `node tools/relay-link.mjs` makes the link.
// Interface: ice() -> servers for RTCPeerConnection · relayOn() · relayInLink(hash) -> login or null · saveRelay(login or null).
import { STUN } from '../data/network.js';

const KEY = 'lanternfall-relay';
const built = import.meta.env.MODE === 'relay' ? Object.values(import.meta.glob('../../relay.json', { eager: true, import: 'default' }))[0] : null;

function clean(r) {
  const text = v => typeof v === 'string' ? v.trim() : '', server = text(r?.server).replace(/^turns?:/, ''), username = text(r?.username), password = text(r?.password);
  return /^[\w.-]+(:\d+)?$/.test(server) && username && password && (server + username + password).length < 400 ? { server, username, password } : null;
}
function current() { try { return clean(built) ?? clean(JSON.parse(localStorage.getItem(KEY))); } catch { return clean(built); } }

export const relayOn = () => !!current();
export function saveRelay(login) { try { login ? localStorage.setItem(KEY, JSON.stringify(login)) : localStorage.removeItem(KEY); return true; } catch { return false; } }
export function relayInLink(hash) { try { return clean(JSON.parse(atob(new URLSearchParams(hash.slice(1)).get('relay')))); } catch { return null; } }
export function ice() { const r = current(); return [...STUN, ...(r ? [{ urls: [`turn:${r.server}`, `turn:${r.server}?transport=tcp`], username: r.username, credential: r.password }] : [])]; }
