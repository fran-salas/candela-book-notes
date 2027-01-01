// Starts Candela. With ?demo in the address it opens a sample library instead,
// kept in its own database so it never touches the visitor's real books or sync.
if (new URLSearchParams(location.search).has('demo')) {
  const REAL = 'booknotes',
    DEMO = 'candela-demo';
  const open = IDBFactory.prototype.open;
  IDBFactory.prototype.open = function (name, ...rest) {
    return open.call(this, name === REAL ? DEMO : name, ...rest);
  };
  if ('BroadcastChannel' in self) {
    const Channel = BroadcastChannel;
    self.BroadcastChannel = class extends Channel {
      constructor(name) {
        super(name === REAL ? DEMO : name);
      }
    };
  }

  const done = (r) =>
    new Promise((ok, no) => {
      r.onsuccess = () => ok(r.result);
      r.onerror = r.onblocked = () => no(r.error);
    });
  try {
    const { records } = await (await fetch('demo-library.json')).json();
    const request = indexedDB.open(REAL, 1);
    request.onupgradeneeded = () =>
      ['recs', 'big', 'files', 'meta'].forEach((s) => request.result.createObjectStore(s));
    const db = await done(request);
    const tx = db.transaction(['recs', 'big', 'files', 'meta'], 'readwrite');
    for (const s of tx.objectStoreNames) tx.objectStore(s).clear(); // every visit starts fresh
    for (const rec of records) tx.objectStore('recs').put({ rec, dirty: false, rev: 1 }, rec.id);
    await new Promise((ok, no) => {
      tx.oncomplete = ok;
      tx.onerror = tx.onabort = () => no(tx.error);
    });
    db.close();
  } catch (e) {
    console.error('The demo library could not be loaded.', e);
  }

  const style = document.createElement('style');
  style.textContent = `section:has(> #sf){display:none}
    #demobar{position:sticky;top:0;z-index:5;padding:10px 16px;text-align:center;font-size:14px;background:#2f7d68;color:#fff}
    #demobar a{color:#fff;font-weight:600}`;
  document.head.append(style);
  const bar = document.createElement('div');
  bar.id = 'demobar';
  bar.innerHTML =
    'Demo with sample books. Try anything: it resets when you reload. <a href="./">Start my own library</a>';
  document.body.prepend(bar);
}
await import('./app.js');
