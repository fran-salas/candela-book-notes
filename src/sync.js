// Optional sync through a private GitHub repository: one small file per book.
import { all, get, put, update, merge, stable, storeOf } from './store.js';
export const state = { text: '', kind: 'off', pending: 0 };
let cfg = null,
  running = false,
  again = false,
  timer = 0,
  hooks = {};
const API = 'https://api.github.com';
async function call(path, opt = {}, raw) {
  const r = await fetch((self.__API || API) + path, {
    cache: 'no-store',
    ...opt,
    headers: {
      Authorization: 'Bearer ' + cfg.token,
      Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
    },
  });
  if (!r.ok) {
    const e = new Error('GitHub answered ' + r.status);
    e.status = r.status;
    throw e;
  }
  return r.json();
}
function b64(str) {
  const u = new TextEncoder().encode(str);
  let s = '';
  for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
  return btoa(s);
}
export async function start(h) {
  hooks = h;
  cfg = await get('meta', 'sync');
  await count();
  addEventListener('online', () => soon(0));
  addEventListener('offline', show);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) soon(300);
  });
  setInterval(() => {
    if (!document.hidden) soon(0);
  }, 300000);
  show();
  soon(0);
}
export const config = () => cfg;
export async function connect(repo, token) {
  const m = repo
    .trim()
    .replace(/^https?:\/\/github\.com\//, '')
    .replace(/(\.git)?\/?$/, '')
    .match(/^([\w.-]+)\/([\w.-]+)$/);
  if (!m) throw new Error('Write the repository as name/repository.');
  const old = cfg;
  cfg = { repo: m[1] + '/' + m[2], token: token.trim() };
  try {
    const r = await call('/repos/' + cfg.repo);
    if (!r.private)
      throw new Error(
        'That repository is public. Make it private first, so nobody else can read your notes.',
      );
    if (r.permissions && !r.permissions.push)
      throw new Error(
        'This key can read the repository but not write to it. Give it "Contents: Read and write".',
      );
    cfg.branch = r.default_branch || 'main';
  } catch (e) {
    cfg = old;
    throw e.status === 401
      ? new Error('GitHub did not accept this key.')
      : e.status === 404
        ? new Error('Repository not found, or the key has no access to it.')
        : e.status
          ? e
          : /fetch|network|load/i.test(e.message)
            ? new Error('No connection to GitHub right now.')
            : e;
  }
  if (!old || old.repo !== cfg.repo)
    for (const s of ['recs', 'big'])
      for (const [id] of await all(s)) await update(s, id, (w) => w && { ...w, sha: undefined, dirty: true });
  await put('meta', 'sync', cfg);
  await sync();
}
export async function disconnect() {
  cfg = null;
  await put('meta', 'sync', null);
  show();
}
export function soon(ms = 4000) {
  if (!cfg) return;
  clearTimeout(timer);
  timer = setTimeout(sync, ms);
}
async function count() {
  let n = 0;
  for (const s of ['recs', 'big']) for (const [, w] of await all(s)) if (w.dirty) n++;
  state.pending = n;
}
function show(err) {
  if (!cfg) {
    state.kind = 'off';
    state.text = 'Only on this device';
  } else if (!navigator.onLine) {
    state.kind = 'wait';
    state.text = state.pending ? 'Offline, saved here' : 'Offline';
  } else if (typeof err === 'string') {
    state.kind = 'bad';
    state.text = err;
  } else if (running) {
    state.kind = 'wait';
    state.text = 'Syncing…';
  } else {
    state.kind = state.pending ? 'wait' : 'ok';
    state.text = state.pending ? 'Saved here, sync pending' : 'Synced';
  }
  hooks.status?.();
}
export async function touched() {
  await count();
  show();
  soon();
}
export async function sync() {
  if (!cfg || !navigator.onLine) {
    show();
    return;
  }
  if (running) {
    again = true;
    return;
  }
  running = true;
  show();
  let err;
  try {
    for (let i = 0; i < 4 && (await pass()); i++);
  } catch (e) {
    err =
      e.status === 401
        ? 'Sync key expired or removed'
        : e.status === 403 || e.status === 429
          ? 'GitHub is busy, will retry'
          : e.status === 404
            ? 'Sync repository not found'
            : e.name === 'QuotaExceededError'
              ? 'This device is out of space'
              : 'Sync failed, will retry';
  }
  running = false;
  await count();
  show(err);
  if (again) {
    again = false;
    soon(1000);
  }
}
async function pass() {
  // returns true when another pass is needed
  let tree = [],
    conflict = false;
  const base = '/repos/' + cfg.repo;
  try {
    tree = (await call(`${base}/git/trees/${encodeURIComponent(cfg.branch)}?recursive=1`)).tree;
  } catch (e) {
    if (e.status !== 409 && e.status !== 404) throw e;
    await call(base);
  }
  const changed = [],
    todo = [];
  for (const f of tree) {
    const m = f.type === 'blob' && f.path.match(/^data\/([\w-]+)\.json$/);
    if (m && (await get(storeOf(m[1]), m[1]))?.sha !== f.sha) todo.push([m[1], f.sha]);
  }
  const pull = async () => {
    for (let j; (j = todo.shift());) {
      const [id, sha] = j,
        s = storeOf(id),
        remote = await call(`${base}/git/blobs/${sha}`, {}, true);
      if (!remote || remote.id !== id || typeof remote.ts !== 'object') continue;
      await update(s, id, (w) => {
        const rec = w ? merge(w.rec, remote) : remote;
        return { rec, sha, rev: (w?.rev || 0) + 1, dirty: stable(rec) !== stable(remote) };
      });
      changed.push(id);
    }
  };
  await Promise.all(Array.from({ length: 6 }, pull));
  if (changed.length) await hooks.changed?.(changed);
  for (const s of ['recs', 'big'])
    for (const [id, w] of await all(s)) {
      if (!w.dirty) continue;
      try {
        const r = await call(`${base}/contents/data/${id}.json`, {
          method: 'PUT',
          body: JSON.stringify({
            message: 'Update notes',
            branch: cfg.branch,
            content: b64(JSON.stringify(w.rec)),
            ...(w.sha ? { sha: w.sha } : {}),
          }),
        });
        await update(s, id, (x) => ({ ...x, sha: r.content.sha, dirty: x.rev !== w.rev }));
      } catch (e) {
        if (e.status === 409 || e.status === 422) conflict = true;
        else throw e;
      }
    }
  return conflict;
}
