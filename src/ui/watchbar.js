// Controls under a replay. Interface: new WatchBar(root, on) · show(names) · hide() · update(tick, length, paused, speed, view). `on` receives (action, value).
const time = t => `${Math.floor(t / 3600)}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}`;
export class WatchBar {
  constructor(root, on) {
    this.box = document.createElement('div'); this.box.className = 'watch'; this.box.hidden = true; root.append(this.box); this.on = on;
    this.box.innerHTML = '<div class="line1"><button data-w="hold"></button><input type="range" min="0" step="1" aria-label="Position in the match"><span class="at"></span></div><div class="line2"><div class="seg" role="group" aria-label="Camera"><button data-w="view" data-v="arena">Both</button><button data-w="view" data-v="0"></button><button data-w="view" data-v="1"></button></div><button data-w="speed"></button><button class="go" data-w="film">Make video</button><button data-w="close">Close</button></div>';
    this.bar = this.box.querySelector('input'); this.bar.oninput = () => on('seek', Number(this.bar.value));
    this.box.addEventListener('click', e => { const b = e.target.closest('[data-w]'); if (b) on(b.dataset.w, b.dataset.v); });
  }
  show(names) { this.box.hidden = false; this.key = ''; names.forEach((n, i) => { this.box.querySelector(`[data-v="${i}"]`).textContent = n; }); }
  hide() { this.box.hidden = true; }
  update(tick, length, paused, speed, view) {
    const key = [tick >> 3, paused, speed, view].join(); if (key === this.key) return; this.key = key; const t = Math.min(tick, length), $ = s => this.box.querySelector(s);
    this.bar.max = length; if (document.activeElement !== this.bar || !paused) this.bar.value = t; $('.at').textContent = `${time(t)} / ${time(length)}`; $('[data-w=hold]').textContent = paused ? 'Play' : 'Pause'; $('[data-w=speed]').textContent = `Speed ${speed}×`;
    for (const b of this.box.querySelectorAll('[data-w=view]')) { b.classList.toggle('on', b.dataset.v === String(view)); b.setAttribute('aria-pressed', b.dataset.v === String(view)); }
  }
}
