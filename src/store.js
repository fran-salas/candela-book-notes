// Local storage: everything lives on the device first. Records: {rec, dirty, sha, rev}
const STORES = ['recs', 'big', 'files', 'meta'];
let dbp = null,
  memory = null;
export let persistent = true;
function open() {
  if (!dbp)
    dbp = new Promise((ok, no) => {
      const r = indexedDB.open('booknotes', 1);
      r.onupgradeneeded = () => STORES.forEach((s) => r.result.createObjectStore(s));
      r.onsuccess = () => {
        const d = r.result;
        d.onclose = () => {
          dbp = null;
        };
        d.onversionchange = () => {
          d.close();
          dbp = null;
        };
        ok(d);
      };
      r.onerror = () => no(r.error);
    });
  return dbp;
}
export async function init() {
  try {
    if (!self.indexedDB) throw 0;
    await open();
  } catch (e) {
    persistent = false;
    memory = Object.fromEntries(STORES.map((s) => [s, new Map()]));
  }
}
async function tx(store, mode, work) {
  for (let attempt = 0; ; attempt++) {
    try {
      const d = await open();
      return await new Promise((ok, no) => {
        const t = d.transaction(store, mode);
        let out;
        work(t.objectStore(store), (v) => {
          out = v;
        });
        t.oncomplete = () => ok(out);
        t.onerror = () => no(t.error);
        t.onabort = () => no(t.error || new Error('Could not save'));
      });
    } catch (e) {
      // iOS can drop the connection when the app sleeps: reopen once
      if (attempt || e?.name === 'QuotaExceededError') throw e;
      dbp = null;
    }
  }
}
export const get = (s, k) =>
  memory
    ? Promise.resolve(memory[s].get(k))
    : tx(s, 'readonly', (o, set) => {
        o.get(k).onsuccess = (e) => set(e.target.result);
      });
export async function all(s) {
  if (memory) return [...memory[s].entries()];
  return tx(s, 'readonly', (o, set) => {
    const l = [];
    o.openCursor().onsuccess = (e) => {
      const c = e.target.result;
      if (c) {
        l.push([c.key, c.value]);
        c.continue();
      } else set(l);
    };
  });
}
export const keys = (s) =>
  memory
    ? Promise.resolve([...memory[s].keys()])
    : tx(s, 'readonly', (o, set) => {
        o.getAllKeys().onsuccess = (e) => set(e.target.result);
      });
// read-modify-write in one transaction, so two windows or a running sync can't overwrite each other
export async function update(s, k, fn) {
  if (memory) {
    const v = fn(memory[s].get(k));
    if (v !== undefined) memory[s].set(k, v);
    return v;
  }
  return tx(s, 'readwrite', (o, set) => {
    o.get(k).onsuccess = (e) => {
      const v = fn(e.target.result);
      if (v !== undefined) o.put(v, k);
      set(v);
    };
  });
}
export const put = (s, k, v) => update(s, k, () => v);
export const del = (s, k) =>
  memory
    ? Promise.resolve(memory[s].delete(k))
    : tx(s, 'readwrite', (o) => {
        o.delete(k);
      });

let last = 0;
export const now = () => (last = Math.max(Date.now(), last + 1));
export const uid = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => b.toString(36).padStart(2, '0'))
    .join('')
    .slice(0, 14);
export function stable(v) {
  if (Array.isArray(v)) return '[' + v.map((x) => stable(x === undefined ? null : x)).join(',') + ']';
  if (v && typeof v === 'object')
    return (
      '{' +
      Object.keys(v)
        .filter((k) => v[k] !== undefined)
        .sort()
        .map((k) => JSON.stringify(k) + ':' + stable(v[k]))
        .join(',') +
      '}'
    );
  return JSON.stringify(v) ?? 'null';
}
const wins = (tb, b, ta, a) => tb > ta || (tb === ta && stable(b) > stable(a));
function union(a = [], b = [], better) {
  const m = new Map(a.map((x) => [x.id, x]));
  for (const x of b) {
    const y = m.get(x.id);
    if (!y || better(x, y)) m.set(x.id, x);
  }
  return [...m.values()];
}
// Field-by-field, note-by-note merge: edits made offline on two devices both survive
export function merge(a, b) {
  const o = { ...a, ts: { ...a.ts } };
  for (const k of Object.keys(b.ts || {}))
    if (wins(b.ts[k], b[k], o.ts[k] ?? -1, o[k])) {
      o[k] = b[k];
      o.ts[k] = b.ts[k];
    }
  if (a.items || b.items) o.items = union(a.items, b.items, (x, y) => wins(x.ts, x, y.ts, y));
  if (a.elements || b.elements) {
    o.elements = union(
      a.elements,
      b.elements,
      (x, y) => x.version > y.version || (x.version === y.version && x.versionNonce < y.versionNonce),
    );
    o.elements.sort((x, y) =>
      x.index && y.index ? (x.index < y.index ? -1 : x.index > y.index ? 1 : 0) : 0,
    );
    o.files = { ...a.files, ...b.files };
  }
  return o;
}
export const storeOf = (id) => (/^(pic|draw)-/.test(id) ? 'big' : 'recs');
