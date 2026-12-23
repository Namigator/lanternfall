// Public servers that tell each computer its outside address, so two homes can connect directly. PeerJS's own relay hosts were
// removed from DNS (checked 2026-12-23); when both networks are strict a relay is needed: see src/net/relay.js.
export const STUN = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];
/** Shown on the title screen and in the zip's name, so two players can compare. Raise it for every file that is sent out. */
export const BUILD = 12;
/** Start of every room's name on the room server. Fixed from now on: RULES.version tells versions apart. */
export const PREFIX = 'lanternfall-v3-';
/** Codes of rooms shown in Open rooms, by kind, and so the most that can be listed at once. 5 letters each. Every look asks all of them, so keep it short. */
export const ROOM_NAMES = { open: ['EMBER', 'FLAME', 'TORCH', 'SPARK', 'CHIME'], locked: ['STONE', 'CEDAR', 'NIGHT', 'VAULT'], auto: ['RIVER', 'TIDES', 'BOATS'] };
/** Time between looks, how long a room gets to answer one, how long a host may take to let a guest in, and how many wrong passwords one guest gets. */
export const ASK_MS = 7000, ANSWER_MS = 3200, HOST_MS = 9000, GUESSES = 5;
/** Room names of files that can't play with this one. */
export const OLD_ROOMS = ['lanternfall-v1-', 'lanternfall-v2-'];
export const TRY_MS = 14000, TRIES = 3, MISSES = 2, SERVER_MS = 20000;
