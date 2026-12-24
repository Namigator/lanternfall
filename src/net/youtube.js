// Uploads a finished video to the YouTube channel of whoever signs in. The sign-in lives in memory only and allows uploading, nothing else.
// Interface: signIn(cfg, signal) -> token (call straight from a click, or the window is blocked) · upload(cfg, token, {blob, still, title, text, privacy}, {onProgress, signal}) -> {id, privacy, thumb}
const SCOPE = 'https://www.googleapis.com/auth/youtube.upload', WAIT = 5 * 60e3, wait = ms => new Promise(r => setTimeout(r, ms)), stopped = () => new DOMException('Stopped', 'AbortError');

export function signIn(cfg, signal) {
  const state = crypto.randomUUID(), back = new URL('youtube.html', location.origin + location.pathname).href, q = new URLSearchParams({ client_id: cfg.id, redirect_uri: back, response_type: 'token', scope: SCOPE, state, prompt: 'select_account' });
  const win = window.open(`${cfg.auth}?${q}`, 'lanternfall-youtube', 'width=520,height=680'); if (!win) return Promise.reject(new Error('The browser blocked the sign-in window. Allow pop-ups for this page and try again.'));
  return new Promise((done, fail) => {
    // Google's pages cut the link between the two windows, so a closed window can't be seen from here: hence the Cancel button and the time limit.
    const line = new BroadcastChannel('lanternfall-youtube'), end = f => v => { line.close(); clearTimeout(late); signal?.removeEventListener('abort', off); f(v); }, late = setTimeout(() => end(fail)(new Error('The sign-in took too long. Try again.')), WAIT), off = () => end(fail)(stopped());
    signal?.addEventListener('abort', off);
    line.onmessage = ({ data }) => { if (data?.state !== state) return; if (data.access_token) end(done)(data.access_token); else end(fail)(new Error(data.error === 'access_denied' ? 'The sign-in was cancelled, or this Google account is not allowed to use the app yet.' : `Google refused the sign-in (${data.error ?? 'no answer'}).`)); };
  });
}

const PLAIN = { quotaExceeded: 'Today\'s upload limit for the game is used up. Try again tomorrow.', uploadLimitExceeded: 'This YouTube channel has reached its upload limit. Try again tomorrow.', youtubeSignupRequired: 'This Google account has no YouTube channel yet. Create one on YouTube first.', authError: 'The sign-in ran out. Press Upload again.', insufficientPermissions: 'The permission to upload was not ticked. Press Upload again and allow it.' };
function reason(x) { let e; try { e = JSON.parse(x.responseText).error; } catch {} const why = e?.errors?.[0]?.reason ?? ''; return new Error(PLAIN[why] ?? (x.status === 401 ? PLAIN.authError : `YouTube said: ${e?.message ?? `error ${x.status}`}`)); }
function call(method, url, { headers = {}, body = null, onProgress, signal }) {
  return new Promise((done, fail) => {
    const x = new XMLHttpRequest(), off = () => x.abort(); x.open(method, url); for (const [k, v] of Object.entries(headers)) x.setRequestHeader(k, v);
    if (onProgress) x.upload.onprogress = e => onProgress(e.loaded); x.onload = () => done(x); x.onerror = () => done(null); x.onabort = () => fail(stopped()); x.onloadend = () => signal?.removeEventListener('abort', off);
    if (signal?.aborted) return fail(stopped()); signal?.addEventListener('abort', off); x.send(body);
  });
}

export async function upload(cfg, token, { blob, still, title, text, privacy }, { onProgress = () => {}, signal } = {}) {
  const auth = { Authorization: `Bearer ${token}` }, about = { snippet: { title, description: text, tags: ['Lanternfall', 'fighting game', 'browser game', '1v1'], categoryId: '20' }, status: { privacyStatus: privacy } };
  const start = await call('POST', `${cfg.api}/videos?uploadType=resumable&part=snippet,status`, { signal, headers: { ...auth, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'video/mp4', 'X-Upload-Content-Length': blob.size }, body: JSON.stringify(about) });
  if (!start) throw new Error('YouTube could not be reached. Check the internet connection.'); if (start.status !== 200) throw reason(start);
  const to = start.getResponseHeader('Location'); if (!to) throw new Error('YouTube gave no place to upload to.');
  let from = 0, fails = 0, got;
  for (;;) {
    const x = await call('PUT', to, { signal, headers: from ? { 'Content-Range': `bytes ${from}-${blob.size - 1}/${blob.size}` } : { 'Content-Type': 'video/mp4' }, body: from ? blob.slice(from) : blob, onProgress: n => onProgress(Math.min(1, (from + n) / blob.size)) });
    if (x && x.status >= 200 && x.status < 300) { got = JSON.parse(x.responseText); break; }
    if (x && x.status < 500 && x.status !== 308) throw reason(x);
    // A dropped line: ask how much arrived and go on from there, so nothing is uploaded twice.
    if (++fails > 5) throw new Error('The upload kept breaking off. The video is still in your downloads.'); await wait(700 * 2 ** (fails - 1));
    const ask = await call('PUT', to, { signal, headers: { 'Content-Range': `bytes */${blob.size}` } }); if (ask && ask.status >= 200 && ask.status < 300) { got = JSON.parse(ask.responseText); break; }
    if (ask?.status === 308) from = Number(/-(\d+)$/.exec(ask.getResponseHeader('Range') ?? '')?.[1] ?? -1) + 1; else if (ask && ask.status < 500) throw reason(ask);
  }
  // Channels without a verified phone number can't set a thumbnail; YouTube then picks one itself.
  const t = still && await call('POST', `${cfg.api}/thumbnails/set?videoId=${encodeURIComponent(got.id)}`, { signal, headers: { ...auth, 'Content-Type': 'image/jpeg' }, body: still });
  return { id: got.id, privacy: got.status?.privacyStatus ?? privacy, thumb: !!t && t.status < 300 };
}
