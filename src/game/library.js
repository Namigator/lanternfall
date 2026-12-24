// The matches kept in this browser. Interface: matches.list() -> newest first · add(record) -> id · get(id) · mark(id, changes) · remove(id) · all async. If the browser refuses storage they last until the page closes.
const KEEP = 60, STORE = 'matches';
let opening = null, loose = new Map();

const ask = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
function open() {
  return opening ??= new Promise(ok => { try { const r = indexedDB.open('lanternfall', 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => ok(null); } catch { ok(null); } });
}
const store = async mode => (await open())?.transaction(STORE, mode).objectStore(STORE);

export const matches = {
  async list() { const s = await store('readonly'), all = s ? await ask(s.getAll()) : [...loose.values()]; return all.sort((x, y) => y.at.localeCompare(x.at)); },
  async add(rec) {
    // The same match from a file, or from the other player, stays one entry.
    const id = `${rec.sum}-${rec.ticks}`, item = { ...rec, id }, s = await store('readwrite'); if (s) await ask(s.put(item)); else loose.set(id, item);
    for (const old of (await this.list()).slice(KEEP)) await this.remove(old.id);
    return id;
  },
  async mark(id, changes) { const r = await this.get(id); if (!r) return; const item = { ...r, ...changes }, s = await store('readwrite'); if (s) await ask(s.put(item)); else loose.set(id, item); },
  async get(id) { const s = await store('readonly'); return s ? ask(s.get(id)) : loose.get(id); },
  async remove(id) { const s = await store('readwrite'); if (s) await ask(s.delete(id)); else loose.delete(id); },
};
