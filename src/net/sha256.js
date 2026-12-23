// SHA-256 of a text as hex. The browser's own version is missing on pages opened from some phones' files, and a room password must work there too.
const K = [], H = [];
for (let n = 2; K.length < 64; n++) { let prime = true; for (let d = 2; d * d <= n; d++) if (n % d === 0) { prime = false; break; } if (!prime) continue; const part = x => ((x - Math.floor(x)) * 2 ** 32) | 0; if (H.length < 8) H.push(part(Math.sqrt(n))); K.push(part(Math.cbrt(n))); }
const rot = (x, n) => (x >>> n) | (x << (32 - n));

export function sha256(text) {
  const src = new TextEncoder().encode(text), size = ((src.length + 72) >> 6) << 6, bytes = new Uint8Array(size), view = new DataView(bytes.buffer), h = [...H], w = new Int32Array(64);
  bytes.set(src); bytes[src.length] = 128; view.setUint32(size - 4, src.length * 8);
  for (let at = 0; at < size; at += 64) {
    for (let i = 0; i < 64; i++) { if (i < 16) { w[i] = view.getInt32(at + i * 4); continue; } const a = w[i - 15], b = w[i - 2]; w[i] = (w[i - 16] + (rot(a, 7) ^ rot(a, 18) ^ (a >>> 3)) + w[i - 7] + (rot(b, 17) ^ rot(b, 19) ^ (b >>> 10))) | 0; }
    let [a, b, c, d, e, f, g, k] = h;
    for (let i = 0; i < 64; i++) { const t = (k + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0, u = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0; k = g; g = f; f = e; e = (d + t) | 0; d = c; c = b; b = a; a = (t + u) | 0; }
    [a, b, c, d, e, f, g, k].forEach((x, i) => { h[i] = (h[i] + x) | 0; });
  }
  return h.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
}
