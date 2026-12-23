// Servers that tell each computer its public address, so two homes can connect directly. PeerJS's own relay hosts were
// removed from DNS (checked 2026-12-23). When both networks are strict only a relay works: fill in relay.json next to index.html
// and rebuild. One of the two players having it is enough. It is git-ignored, and it can be read out of any file built with it.
// Only `vite build --mode relay` includes it, so files made for other people never carry the login.
const relay = import.meta.env.MODE === 'relay' ? Object.values(import.meta.glob('../../relay.json', { eager: true, import: 'default' }))[0] ?? {} : {};
export const RELAY = !!(relay.server && relay.username && relay.password), host = String(relay.server ?? '').trim().replace(/^turns?:/, '');
export const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' },
  ...(RELAY ? [{ urls: [`turn:${host}`, `turn:${host}?transport=tcp`], username: relay.username.trim(), credential: relay.password.trim() }] : [])];
/** Shown on the title screen and in the zip's name, so two players can compare. Raise it for every file that is sent out. */
export const BUILD = 6;
/** Room names of files that can't play with this one. */
export const OLD_ROOMS = ['lanternfall-v1-', 'lanternfall-v2-'];
export const TRY_MS = 14000, TRIES = 3, MISSES = 2, SERVER_MS = 20000;
