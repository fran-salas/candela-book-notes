import * as db from './store.js';
import * as sync from './sync.js';
import * as G from './graph.js';
import defaults from './topics.js';
import { marked, fold, has } from './text.js';
import * as kindle from './kindle.js';
const VERSION = __VERSION__;
const $ = (s, r = document) => r.querySelector(s),
  $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const recs = new Map();
let topicList = [];
const STATUS = ['To read', 'Reading', 'Read'];
// Statuses of earlier versions. A book that was "Learning pending" had been read already: `learned` keeps it ticked in the tracks.
const OLD = {
  'Learning pending': { status: 'Reading', learned: true },
  'On hold': { status: 'To read' },
};
const num = (n) => Number(n).toLocaleString('en-GB');
// dark unless this device says otherwise; index.html applies the choice before the first paint
const isDark = () => document.documentElement.dataset.theme !== 'light';
function setDark(on) {
  document.documentElement.dataset.theme = on ? 'dark' : 'light';
  $('meta[name=theme-color]')?.setAttribute('content', on ? '#000000' : '#f2f2f7');
  try {
    on ? localStorage.removeItem('light') : localStorage.setItem('light', '1');
  } catch (e) {}
}

/* ---------- data ---------- */
const books = () =>
  [...recs.values()].map((w) => w.rec).filter((r) => r.type === 'book' && !r.deleted && r.title);
const book = (id) => {
  const r = recs.get(id)?.rec;
  return r && r.type === 'book' && !r.deleted ? r : null;
};
function readTopics() {
  const r = recs.get('topics')?.rec;
  topicList = (r?.items || []).filter((t) => !t.del);
}
const themes = () => topicList.filter((t) => !t.theme);
const topicsIn = (id) => topicList.filter((t) => t.theme === id);
const topic = (id) => topicList.find((t) => t.id === id);
const themeOf = (id) => {
  const t = topic(id);
  return t && topicList.find((x) => x.id === t.theme);
};
const themesOf = (b) => [...new Set((b.topics || []).map((k) => themeOf(k)?.id).filter(Boolean))];
const NONE = { id: 'none', name: 'No topic yet', color: '#77756d' };
const colorOf = (b) => (b.topics || []).map(themeOf).find(Boolean)?.color || NONE.color;
const items = (b, ...k) =>
  (b.items || [])
    .filter((i) => !i.del && k.includes(i.k))
    .sort((a, c) => (a.made || a.ts) - (c.made || c.ts));
async function updateStatuses() {
  for (const b of books())
    if (OLD[b.status]) await commit(b.id, (r) => OLD[r.status] && set(r, OLD[r.status]));
}
const chan = 'BroadcastChannel' in self ? new BroadcastChannel('booknotes') : null;
if (chan)
  chan.onmessage = async (e) => {
    await reload(e.data);
    refresh();
  };
async function reload(ids) {
  for (const id of ids)
    if (db.storeOf(id) === 'recs') {
      const w = await db.get('recs', id);
      if (w) recs.set(id, w);
    }
  readTopics();
}
async function commit(id, mut, type = 'book') {
  try {
    const w = await db.update(db.storeOf(id), id, (old) => {
      const r = structuredClone(
        old?.rec || { id, type, ts: {}, ...(type === 'draw' ? { elements: [], files: {} } : { items: [] }) },
      );
      mut(r);
      return { ...old, rec: r, dirty: true, rev: (old?.rev || 0) + 1 };
    });
    if (db.storeOf(id) === 'recs') recs.set(id, w);
    if (id === 'topics') readTopics();
    chan?.postMessage([id]);
    sync.touched();
    return w.rec;
  } catch (e) {
    toast(
      e?.name === 'QuotaExceededError'
        ? 'This device is out of space. Your last change was not saved.'
        : 'That change could not be saved. Please try again.',
    );
    throw e;
  }
}
const set = (r, o) => {
  for (const k in o) {
    r[k] = o[k];
    r.ts[k] = db.now();
  }
};
const setItem = (r, it) => {
  const i = r.items.findIndex((x) => x.id === it.id),
    n = { ...r.items[i], ...it, ts: db.now() };
  if (i < 0) {
    n.made = n.ts;
    r.items.push(n);
  } else r.items[i] = n;
};

/* ---------- small helpers ---------- */
let tt;
function toast(msg, undo) {
  const t = $('#toast');
  t.innerHTML = esc(msg) + (undo ? ' <button id="undo">Undo</button>' : '');
  t.hidden = false;
  if (undo)
    $('#undo').onclick = () => {
      t.hidden = true;
      undo();
    };
  clearTimeout(tt);
  tt = setTimeout(() => (t.hidden = true), undo ? 8000 : 4000);
}
const draft = {
  get(k) {
    try {
      return localStorage.getItem('d:' + k) || '';
    } catch (e) {
      return '';
    }
  },
  set(k, v) {
    try {
      v ? localStorage.setItem('d:' + k, v) : localStorage.removeItem('d:' + k);
    } catch (e) {}
  },
};
const date = (d) =>
  d
    ? new Date(d + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    : '';
const stars = (n) =>
  n
    ? `<span class="stars" aria-label="${n} out of 5 stars">${'★'.repeat(n)}<i>${'★'.repeat(5 - n)}</i></span>`
    : '';
const go = (h) => {
  if (location.hash === h || (!location.hash && h === '#map')) render();
  else location.hash = h;
};
const row = (b, extra = '') =>
  `<a class="card row" href="#book/${b.id}"><span class="bar" style="background:${colorOf(b)}"></span><span class="grow"><b>${esc(b.title)}</b><small>${esc(b.author)}${b.author && b.status ? ' · ' : ''}${esc(b.status || '')}</small>${extra}</span>${stars(b.rating)}</a>`;
const chip = (k, link = true) => {
  const t = topic(k),
    h = themeOf(k);
  return t && h
    ? `<${link ? `a href="#theme/${h.id}/${k}"` : 'span'} class="chip" style="--c:${h.color}">${esc(t.name)}</${link ? 'a' : 'span'}>`
    : '';
};

/* ---------- pages ---------- */
let sel = null,
  page = 0,
  query = '',
  filter = 'All',
  flash = null,
  stale = false;
const view = $('#view');
function parts() {
  return location.hash
    .slice(1)
    .split('/')
    .map((s) => {
      try {
        return decodeURIComponent(s);
      } catch (e) {
        return s;
      }
    });
}
function render() {
  stale = false;
  const [p, a, b] = parts();
  document.body.dataset.page = p || 'map';
  $$('nav a').forEach((n) =>
    n.toggleAttribute(
      'aria-current',
      n.dataset.p ===
        (p === 'theme' || !p
          ? 'map'
          : ['book', 'edit', 'add', 'stats', 'tracks', 'track', 'kindle'].includes(p)
            ? 'books'
            : p),
    ),
  );
  if (p === 'theme') themePage(a, b);
  else if (p === 'books') booksPage();
  else if (p === 'book') bookPage(a, b);
  else if (p === 'kindle') kindlePage();
  else if (p === 'add' || p === 'edit') formPage(p === 'edit' ? a : null);
  else if (p === 'stats') statsPage(a);
  else if (p === 'tracks') tracksPage();
  else if (p === 'track') trackPage(a);
  else if (p === 'options') optionsPage();
  else if (p === 'topics') topicsPage();
  else mapPage();
}
const busy = () =>
  /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') ||
  !$('#over').hidden ||
  ['add', 'edit', 'kindle'].includes(parts()[0]) ||
  $('.editing');
function refresh() {
  if (busy()) {
    stale = true;
    return;
  }
  const y = scrollY;
  render();
  scrollTo(0, y);
}
document.addEventListener('focusout', () =>
  setTimeout(() => {
    if (stale && !busy()) refresh();
  }, 400),
);
const searchBox = () =>
  `<div class="search"><input type="search" id="q" placeholder="Search any word" aria-label="Search books and notes" value="${esc(query)}" autocomplete="off" enterkeyhint="search"></div><div id="res"></div>`;
function wireSearch() {
  const q = $('#q');
  if (!q) return;
  const f = () => {
    query = q.value;
    results();
  };
  q.oninput = f;
  q.onkeydown = (e) => {
    if (e.key === 'Enter') q.blur();
  };
  results();
}
function results() {
  const words = fold(query.trim()).split(/\s+/).filter(Boolean);
  document.body.classList.toggle('searching', !!words.length);
  if (!words.length) {
    $('#res').innerHTML = '';
    return;
  }
  const out = [];
  for (const b of books()) {
    const hit = (kind, text, tab, item) => {
      if (has(text, words))
        out.push([
          kind === 'Title' ? 0 : kind === 'Author' ? 1 : 2,
          `<a class="card" href="#book/${b.id}/${tab}" data-flash="${item || ''}"><small><i class="pip" style="background:${colorOf(b)}"></i>${kind === 'Title' ? esc(b.author || 'Book') : kind + ' · ' + esc(b.title)}</small>${marked(text, words)}</a>`,
        ]);
    };
    hit('Title', b.title, 'summary');
    if (b.author) hit('Author', b.author, 'summary');
    for (const k of b.topics || []) {
      const t = topic(k),
        h = themeOf(k);
      if (t && h) hit('Topic', h.name + ' › ' + t.name, 'summary');
    }
    for (const i of items(b, 'note', 'quote'))
      hit(i.k === 'quote' ? 'Passage' : 'Note', i.text, 'notes', i.id);
    for (const i of items(b, 'pic')) if (i.text) hit('Picture', i.text, 'notes', i.id);
    for (const i of items(b, 'chapter'))
      hit('Chapter', [i.title, i.text].filter(Boolean).join(': '), 'notes', i.id);
    for (const [k, n] of [
      ['big', 'Claims'],
      ['changed', 'Verdict'],
      ['action', 'What I’ll do different'],
    ])
      if (b[k]) hit(n, b[k], 'summary', k);
    if (b.drawText) hit('Mind map', b.drawText, 'summary');
  }
  out.sort((a, b) => a[0] - b[0]);
  $('#res').innerHTML = out.length
    ? `<p class="mute">${out.length} result${out.length > 1 ? 's' : ''}</p>` +
      out
        .slice(0, 80)
        .map((x) => x[1])
        .join('') +
      (out.length > 80 ? '<p class="mute">Add another word to narrow it down.</p>' : '')
    : `<p class="mute">Nothing found for "${esc(query.trim())}".</p>`;
}
const note = () =>
  db.persistent
    ? ''
    : '<p class="banner bad">This browser is not letting the app save. Leave private browsing, or open it from the Home Screen icon.</p>';
// the map is as wide as it can be, and as tall as its circle needs
const mapSize = (under = 0) => {
  const wide = innerWidth >= 900;
  return [
    $('#map').clientWidth,
    Math.max(380, Math.min(innerHeight - (wide ? 170 + under : 190), wide ? 760 : 620)),
  ];
};
function wireMap(pick) {
  $('#map').onclick = (e) => {
    const n = e.target.closest('[data-n]');
    if (n) pick(n.dataset.n);
    else pick(null);
  };
  $('#map').onkeydown = (e) => {
    const n = e.target.closest('[data-n]');
    if (n && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      pick(n.dataset.n);
    }
  };
}
function mapPage() {
  const all = books();
  if (!all.length) return welcome();
  view.innerHTML = `${note()}<h1 class="unseen">Map</h1><div class="split"><div id="map"></div><aside>${
    all.filter((b) => b.status === 'Reading').length
      ? `<h2>Reading now</h2>${all
          .filter((b) => b.status === 'Reading')
          .sort((x, y) => (y.started || '').localeCompare(x.started || ''))
          .slice(0, 5)
          .map((b) => row(b))
          .join('')}`
      : ''
  }</aside></div>`;
  const loose = all.some((b) => !themesOf(b).length),
    ts = loose ? [...themes(), NONE] : themes();
  $('#map').innerHTML = G.home(...mapSize(), ts, all, (b) => (themesOf(b).length ? themesOf(b) : ['none']));
  wireMap((k) => k && go('#theme/' + k));
}
function themePage(id, topicId) {
  const t = id === 'none' ? NONE : themes().find((x) => x.id === id);
  if (!t) return go('#map');
  const all = books()
    .filter((b) => (id === 'none' ? !themesOf(b).length : themesOf(b).includes(id)))
    .sort((a, b) => (b.rating || 0) - (a.rating || 0) || a.title.localeCompare(b.title));
  const tops = topicsIn(id).filter((k) => all.some((b) => b.topics.includes(k.id)));
  if (themePage.key !== id + '/' + topicId) {
    page = 0;
    sel = topicId || null;
    themePage.key = id + '/' + topicId;
  }
  if (sel && !topic(sel) && !book(sel)) sel = null;
  const pool = topicId && topic(topicId) ? all.filter((b) => b.topics.includes(topicId)) : all;
  const per = innerWidth < 900 ? 8 : innerHeight < 900 ? 10 : 14,
    pages = Math.max(1, Math.ceil(pool.length / per));
  page = Math.min(page, pages - 1);
  const shown = pool.slice(page * per, page * per + per);
  view.innerHTML = `<header class="bar1"><a class="back" href="#map">Map</a><h1><i class="pip big" style="background:${t.color}"></i>${esc(t.name)}</h1></header>
   <div class="split"><div><div id="map"></div>${pages > 1 ? `<div class="pager"><button class="btn" data-act="pg" data-d="-1" ${page ? '' : 'disabled'}>←</button><span>${page + 1} of ${pages}</span><button class="btn" data-act="pg" data-d="1" ${page < pages - 1 ? '' : 'disabled'}>→</button></div>` : ''}${
     tops.length > 1
       ? `<div class="filters topics"><a class="btn ${topicId ? '' : 'pri'}" href="#theme/${id}" data-replace>All</a>${tops.map((k) => `<a class="btn ${k.id === topicId ? 'pri' : ''}" href="#theme/${id}/${k.id}" data-replace>${esc(k.name)}</a>`).join('')}</div>`
       : ''
   }</div><aside id="panel" aria-live="polite"></aside></div>`;
  $('#map').innerHTML = G.theme(...mapSize(130), t, tops, shown, colorOf);
  const panel = () => {
    const b = sel && book(sel),
      k = sel && topic(sel);
    $('#panel').innerHTML = b
      ? `<h2>${esc(b.title)}</h2><p class="mute">${esc(b.author)} ${stars(b.rating)}</p>${b.big ? `<p>${esc(b.big)}</p>` : ''}<div class="chips">${b.topics.map((x) => chip(x)).join('')}</div><a class="btn pri" href="#book/${b.id}">Open book</a>${linked(b)}`
      : k
        ? `<h2>${esc(k.name)}</h2>${((l) => (l.length ? l.map((x) => row(x)).join('') : '<p class="mute">No books here yet.</p>'))(all.filter((x) => x.topics.includes(k.id)))}${topicId ? '' : `<a class="btn" href="#theme/${id}/${k.id}">Show only this topic</a>`}`
        : `${all.length ? '' : '<p class="mute">No books here yet.</p>'}${all.map((x) => row(x)).join('')}`;
  };
  const pick = (k) => {
    sel = k === sel ? null : k;
    G.select($('#map'), sel);
    panel();
  };
  wireMap(pick);
  G.select($('#map'), sel);
  panel();
}
function related(b) {
  // your own links first, then books that share topics
  const mine = (b.links || []).map((l) => ({ b: book(l.id), why: l.why, mine: true })).filter((x) => x.b);
  for (const o of books())
    for (const l of o.links || [])
      if (l.id === b.id && !mine.some((m) => m.b.id === o.id))
        mine.push({ b: o, why: l.why, mine: true, back: true });
  const auto = books()
    .filter((o) => o.id !== b.id && !mine.some((m) => m.b.id === o.id))
    .map((o) => ({ b: o, s: (o.topics || []).filter((k) => (b.topics || []).includes(k) && topic(k)) }))
    .filter((x) => x.s.length)
    .sort((x, y) => y.s.length - x.s.length || (y.b.rating || 0) - (x.b.rating || 0))
    .slice(0, 5);
  return { mine, auto };
}
function linked(b) {
  const { mine, auto } = related(b);
  if (!mine.length && !auto.length) return '';
  return `<h2>Connected books</h2>${mine.map((x) => row(x.b, `<small class="why">${esc(x.why || 'Linked by you')}</small>`)).join('')}${auto.map((x) => row(x.b, `<small class="why">Both: ${x.s.map((k) => esc(topic(k).name)).join(', ')}</small>`)).join('')}`;
}
const cover = (b) =>
  `<a class="cover" style="--c:${colorOf(b)}" href="#book/${b.id}"><b>${esc(b.title)}</b><small>${esc(b.author)}</small></a>`;
const shelfAt = {};
const booksHead = (
  t,
) => `<header class="bar1 head"><h1 class="large">Books</h1><div class="acts"><a class="btn" href="#stats">Stats</a><a class="btn pri" href="#add">Add book</a></div></header>
  <div class="tabs" role="tablist"><a role="tab" aria-selected="${!t}" href="#books" data-replace>Shelves</a><a role="tab" aria-selected="${!!t}" href="#tracks" data-replace>Tracks</a></div>`;
/* reading tracks: start, then a branch of your choice, then expert */
const tracks = () =>
  [...recs.values()]
    .map((w) => w.rec)
    .filter((r) => r.type === 'track' && !r.deleted && Array.isArray(r.steps))
    .sort((a, b) => (a.order || 0) - (b.order || 0) || a.name.localeCompare(b.name));
const isDone = (b) => b.status === 'Read' || (b.status === 'Reading' && !!b.learned);
const trackBooks = (t) =>
  t.steps
    .flatMap((s) => s.books)
    .map((x) => book(x[0]))
    .filter(Boolean);
const bar = (n, of) => `<span class="track"><i style="width:${of ? (n / of) * 100 : 0}%"></i></span>`;
function tracksPage() {
  view.innerHTML = `${note()}${booksHead(true)}<div class="tracks">${
    tracks()
      .map((t) => {
        const l = trackBooks(t),
          n = l.filter(isDone).length,
          next = l.find((b) => !isDone(b));
        return `<a class="card tcard" href="#track/${t.id}"><b>${esc(t.name)}</b><small>${n} of ${l.length} read</small>${bar(n, l.length)}${next ? `<small>Next: ${esc(next.title)}</small>` : '<small>Finished</small>'}</a>`;
      })
      .join('') || '<p class="mute">No tracks yet.</p>'
  }</div>`;
}
function trackPage(id) {
  const t = tracks().find((x) => x.id === id);
  if (!t || !t.steps.length) return go('#tracks');
  const flat = t.steps.length < 3;
  const l = trackBooks(t),
    n = l.filter(isDone).length,
    mid = t.steps.slice(1, -1),
    first = t.steps[0].books.length,
    deep = Math.max(0, ...mid.map((s) => s.books.length));
  const stops = (s, from) =>
    `<ol class="stops">${s.books
      .map(([k, d], i) => {
        const b = book(k);
        return b
          ? `<li class="${isDone(b) ? 'done' : b.status === 'Reading' ? 'now' : ''}"><i>${isDone(b) ? '✓' : from + i}</i><a href="#book/${b.id}"><b>${esc(b.title)}</b><small>${esc(b.author)}</small>${d ? `<span>${esc(d)}</span>` : ''}${isDone(b) || b.status === 'Reading' ? `<em>${isDone(b) ? 'Read' : 'Reading'}</em>` : ''}</a></li>`
          : '';
      })
      .join('')}</ol>`;
  view.innerHTML = `<header class="bar1"><a class="back" href="#tracks">Tracks</a></header><h1 class="large">${esc(t.name)}</h1><div class="tprog">${bar(n, l.length)}<small>${n} of ${l.length} read</small></div>
   ${
     flat
       ? t.steps
           .map(
             (s, i) =>
               (s.name ? `<h2>${esc(s.name)}</h2>` : '<br>') +
               stops(s, 1 + t.steps.slice(0, i).flatMap((x) => x.books).length),
           )
           .join('')
       : `<h2>${esc(t.steps[0].name)}</h2>${stops(t.steps[0], 1)}
   <h2>Then choose what interests you</h2><div class="branches" style="--n:${mid.length}">${mid.map((s) => `<section class="card branch"><h3>${esc(s.name)}</h3><small>${esc(s.sub)}</small>${stops(s, first + 1)}</section>`).join('')}</div>
   <h2>${esc(t.steps.at(-1).name)}</h2>${stops(t.steps.at(-1), first + deep + 1)}`
   }`;
}
function booksPage() {
  const sort = {
    recent: (a, b) => (b.started || '').localeCompare(a.started || ''),
    title: (a, b) => a.title.localeCompare(b.title),
    rating: (a, b) => (b.rating || 0) - (a.rating || 0) || a.title.localeCompare(b.title),
  };
  const s = booksPage.sort || 'recent',
    l = books()
      .filter((b) => filter === 'All' || b.status === filter)
      .sort(sort[s]);
  const shelves = [...themes(), NONE]
    .map((t) => [t, l.filter((b) => (t === NONE ? !themesOf(b).length : themesOf(b).includes(t.id)))])
    .filter((x) => x[1].length);
  view.innerHTML = `${note()}${booksHead(false)}${searchBox()}<div class="hideS"><div class="filters">${['All', ...STATUS].map((x) => `<button class="btn ${x === filter ? 'pri' : ''}" data-act="filter" data-v="${x}" aria-pressed="${x === filter}">${x}</button>`).join('')}</div>
   <label class="inline">Order <select id="sort"><option value="recent">Latest started</option><option value="title">Title</option><option value="rating">Rating</option></select></label>
   <div class="shelves">${shelves.map(([t, x]) => `<section class="shelf"><h2><a href="#theme/${t.id}"><i class="pip" style="background:${t.color}"></i>${esc(t.name)}</a></h2><div class="books" data-shelf="${t.id}">${x.map(cover).join('')}</div></section>`).join('') || '<p class="mute">No books here yet.</p>'}</div></div>`;
  $$('[data-shelf]').forEach((e) => {
    e.scrollLeft = shelfAt[e.dataset.shelf] || 0;
    e.onscroll = () => {
      shelfAt[e.dataset.shelf] = e.scrollLeft;
    };
  });
  $('#sort').value = s;
  $('#sort').onchange = (e) => {
    booksPage.sort = e.target.value;
    booksPage();
  };
  wireSearch();
}
function statsPage(pick) {
  const done = books().filter((b) => /^\d{4}/.test(b.finished || '')),
    Y = {};
  for (const b of done) {
    const y = b.finished.slice(0, 4),
      o = (Y[y] ??= { n: 0, p: 0 });
    o.n++;
    o.p += b.pages || 0;
  }
  const ys = Object.keys(Y).sort().reverse(),
    max = Math.max(1, ...ys.map((y) => Y[y].p)),
    total = ys.reduce((n, y) => n + Y[y].p, 0),
    y = Y[pick] ? pick : ys[0];
  const list = done
      .filter((b) => b.finished.startsWith(y || '-'))
      .sort((a, b) => b.finished.localeCompare(a.finished)),
    none = done.filter((b) => !b.pages);
  view.innerHTML =
    `<header class="bar1"><a class="back" href="#books">Books</a></header><h1 class="large">Pages read</h1>` +
    (ys.length
      ? `<section class="card big"><b>${num(total)}</b><span class="mute">pages in ${done.length - none.length} finished book${done.length - none.length === 1 ? '' : 's'}</span></section>
   <section class="card years">${ys.map((k) => `<a href="#stats/${k}" data-replace class="year" ${k === y ? 'aria-current="true"' : ''}><span>${k}</span><span class="track"><i style="width:${((Y[k].p / max) * 100).toFixed(1)}%"></i></span><span class="val"><b>${num(Y[k].p)}</b><small>${Y[k].n} book${Y[k].n === 1 ? '' : 's'}</small></span></a>`).join('')}</section>
   ${none.length ? `<p class="mute">${none.length} finished book${none.length === 1 ? ' has' : 's have'} no page count, so ${none.length === 1 ? 'it is' : 'they are'} not in these totals. Open one below to add it.</p>` : ''}
   <h2>Finished in ${y}</h2>${list.map((b) => `<a class="card row" href="#${b.pages ? 'book' : 'edit'}/${b.id}"><span class="bar" style="background:${colorOf(b)}"></span><span class="grow"><b>${esc(b.title)}</b><small>${esc(b.author)}</small></span><span class="pgs">${b.pages ? num(b.pages) : 'Add pages'}</span></a>`).join('')}`
      : '<p>Your pages per year appear here once a book has a finish date and a number of pages.</p>');
}
const TABS = [
  ['summary', 'Summary'],
  ['notes', 'Notes'],
];
function bookPage(id, tab) {
  const b = book(id);
  if (!b) {
    view.innerHTML = '<p>This book is not here any more.</p><a class="btn" href="#books">All books</a>';
    return;
  }
  if (!TABS.some((t) => t[0] === tab)) tab = 'summary';
  const line = (k, v) => (v ? `<div><dt>${k}</dt><dd>${v}</dd></div>` : '');
  view.innerHTML = `<header class="bar1"><button class="back" data-act="back">Back</button><a class="btn" href="#edit/${id}">Edit</a></header>
   <div class="booktop"><i class="spine" style="background:${colorOf(b)}"></i><div><h1 class="title">${esc(b.title)}</h1><p class="author">${esc(b.author)}</p></div></div>
   <details class="meta"><summary>Details</summary><dl>${line('Rating', stars(b.rating))}${line('Pages', b.pages ? num(b.pages) : '')}${line('Status', esc(b.status))}${line('Started', date(b.started))}${line('Finished', date(b.finished))}${line('Publisher', esc(b.publisher))}${line('ISBN', esc(b.isbn))}${line(
     'Track',
     tracks()
       .filter((t) => t.steps.some((x) => x.books.some((y) => y[0] === id)))
       .map((t) => `<a href="#track/${t.id}">${esc(t.name)}</a>`)
       .join(', '),
   )}${line('Link', /^https?:\/\//.test(b.link || '') ? `<a href="${esc(b.link)}" target="_blank" rel="noopener">Open</a>` : '')}</dl>
    <div class="chips">${(b.topics || []).map((k) => chip(k)).join('')}</div></details>
   <div class="tabs" role="tablist">${TABS.map(([k, n]) => `<a role="tab" aria-selected="${k === tab}" href="#book/${id}/${k}" data-replace>${n}</a>`).join('')}</div>
   <div class="split book"><section id="tab"></section><aside>${linked(b)}<button class="btn" data-act="link">Link another book</button></aside></div>`;
  ({ notes: notesTab, summary: summaryTab })[tab](b);
  if (flash) {
    const e = $(`[data-item="${CSS.escape(flash)}"]`);
    flash = null;
    if (e) {
      e.scrollIntoView({ block: 'center' });
      e.classList.add('flash');
    }
  }
}
const linkify = (t) =>
  esc(t).replace(
    /https?:\/\/[^\s<]+/g,
    (u) => `<a href="${u}" target="_blank" rel="noopener">${u.length > 60 ? u.slice(0, 57) + '…' : u}</a>`,
  );
// Chapters are closed until you open them. The ones you opened stay open while the app is open.
const opened = new Set();
const place = (i) => i.title || (i.k === 'quote' && i.loc ? 'Location ' + i.loc : '');
const card = (i, b) =>
  `<article class="card item" data-item="${i.id}">${place(i) ? `<small>${esc(place(i))}</small>` : ''}${i.k === 'pic' ? `<img data-pic="${esc(i.pic)}" alt="${esc(i.text || 'Picture from ' + b.title)}">` : ''}${i.k === 'quote' ? `<blockquote>${esc(i.text)}</blockquote>` : i.text ? `<p>${linkify(i.text)}</p>` : ''}<button class="more" data-act="edititem" data-id="${i.id}" aria-label="Edit this">Edit</button></article>`;
async function loadPics() {
  for (const im of $$('img[data-pic]')) {
    const w = await db.get('big', im.dataset.pic);
    if (w) im.src = w.rec.data;
    else
      im.replaceWith(
        Object.assign(document.createElement('p'), {
          className: 'mute',
          textContent: 'This picture arrives with the next sync.',
        }),
      );
  }
}
// Notes belong to a chapter. One without a chapter, or whose chapter was deleted, counts as chapter 1.
// They come in the order of the book, whatever the order they were created in. `no` is the order of creation.
const chapters = (b) => {
  const l = items(b, 'chapter').map((c, no) => ({ ...c, no }));
  if (!l.length) return [{ id: b.id + '-ch1', k: 'chapter', title: '', text: '', virtual: true, no: 0 }];
  const name = new Map(l.map((c) => [c, chapterName(c, l)]));
  return l
    .map((c) => [chapterPlace(name.get(c)), name.get(c), c])
    .sort(
      ([p, x, a], [q, y, c]) =>
        p[0] - q[0] ||
        p[1] - q[1] ||
        (p[0] === 3 ? x.localeCompare(y, undefined, { numeric: true }) : a.no - c.no),
    )
    .map((x) => x[2]);
};
// introduction, then the numbered ones, then epilogue, then the rest from A to Z
const NUMBERS = 'one two three four five six seven eight nine ten eleven twelve'.split(' ');
const NUMEROS = 'uno dos tres cuatro cinco seis siete ocho nueve diez once doce'.split(' ');
const ROMAN = { i: 1, v: 5, x: 10, l: 50, c: 100 };
const roman = (t) =>
  [...t].reduce((n, c, i) => n + (ROMAN[c] < (ROMAN[t[i + 1]] || 0) ? -ROMAN[c] : ROMAN[c]), 0);
function chapterPlace(title) {
  const t = fold(title).trim();
  if (/^(introduc|prolog|prefac|foreword)/.test(t)) return [0, 0];
  const m =
    t.match(/^(\d+(?:\.\d+)?)\b/) ||
    t.match(
      /^(?:\p{L}+ )?(?:chapter|ch|capitulo|cap|part|parte|step|paso|lesson|leccion)\.? *(\d+(?:\.\d+)?|[ivxlc]+|\p{L}+)(?!\p{L})/u,
    );
  if (m) {
    const w = m[1],
      k = Math.max(NUMBERS.indexOf(w), NUMEROS.indexOf(w)),
      n = /^\d/.test(w) ? +w : k >= 0 ? k + 1 : /^[ivxlc]+$/.test(w) ? roman(w) : NaN;
    if (n >= 0) return [1, /^(before|antes) /.test(t) ? n - 0.5 : n];
  }
  return [/^(epilog|conclusi|afterword)/.test(t) ? 2 : 3, 0];
}
const firstOf = (l) => l.find((c) => c.no === 0);
const chapterOf = (i, l) => (l.some((c) => c.id === i.chap) ? i.chap : firstOf(l).id);
// A chapter that says its own number, or came from an import, is shown exactly as written. Others are numbered by position.
const named = (c) =>
  !!c.title &&
  (/^(im|kn)-/.test(c.id) ||
    /^\s*(before |from )?(chapter|cap[ií]tulo|part|parte|introduc|prolog|pr[oó]logo|epilog|ep[ií]logo|\d+\b)/i.test(
      c.title,
    ));
const chapterName = (c, l) =>
  named(c) || (c.title && l?.some(named))
    ? c.title
    : 'Chapter ' + (c.no + 1) + (c.title ? ' · ' + c.title : '');
const chapterOptions = (l, pick) =>
  l
    .map(
      (c, n) =>
        `<option value="${c.id}" ${c.id === pick ? 'selected' : ''}>${esc(chapterName(c, l))}</option>`,
    )
    .join('');
const keepFirst = (r, first) => {
  if (first.virtual && !r.items.some((i) => i.id === first.id && !i.del))
    setItem(r, { id: first.id, k: 'chapter', title: '', text: '', del: false });
};
let composing = null; // the book whose note form is open
function notesTab(b) {
  const l = chapters(b),
    all_ = items(b, 'note', 'quote', 'pic'),
    // own notes first, the newest on top; then Kindle highlights in the order of the book
    notes = [
      ...all_.filter((i) => !i.loc).reverse(),
      ...all_.filter((i) => i.loc).sort((x, y) => x.loc - y.loc),
    ],
    last = draft.get(b.id + 'chap'),
    pick = l.some((c) => c.id === last) ? last : l[0].id;
  $('#tab').innerHTML =
    `<div class="acts addbar"><button class="btn" id="addnote" aria-controls="composer" aria-expanded="${composing === b.id}"></button><a class="btn" href="#kindle">Import from Kindle</a></div>
    <div class="composer" id="composer" ${composing === b.id ? '' : 'hidden'}><label class="inline">Chapter <select id="cchap">${chapterOptions(l, pick)}<option value="+">+ New chapter</option></select></label>
    <input type="text" id="ctitle" placeholder="Name of the new chapter (optional)" aria-label="Name of the new chapter" hidden>
    <textarea id="ctext" rows="3" placeholder="In my own words…" aria-label="Note">${esc(draft.get(b.id + 'note'))}</textarea>
    <div class="acts"><button class="btn pri" id="csave">Save note</button><label class="btn">Add picture<input type="file" id="cpic" accept="image/*" multiple hidden></label></div></div>` +
    l
      .map((c, n) => {
        const mine = notes.filter((i) => chapterOf(i, l) === c.id);
        // a search result opens the chapter it is in
        if (flash && (c.id === flash || mine.some((i) => i.id === flash))) opened.add(c.id);
        const open = opened.has(c.id);
        return `<section class="chapter${open ? ' open' : ''}" data-item="${c.id}"><header class="chead" data-act="toggle" data-id="${c.id}"><h2><button aria-expanded="${open}" aria-controls="in-${c.id}">${esc(chapterName(c, l))}</button></h2><span class="count" aria-label="${mine.length} note${mine.length === 1 ? '' : 's'}">${mine.length}</span><button class="more" data-act="editchapter" data-id="${c.id}">${c.text ? 'Edit' : 'Add summary'}</button></header>
     <div class="inside" id="in-${c.id}" ${open ? '' : 'hidden'}>${c.text ? `<p class="summary">${esc(c.text)}</p>` : ''}<div class="cedit"></div>${
       mine.map((i) => card(i, b)).join('') || '<p class="mute">No notes yet.</p>'
     }</div></section>`;
      })
      .join('');
  const t = $('#ctext'),
    sel = $('#cchap'),
    h = $('#ctitle'),
    add = $('#addnote');
  const label = () => {
    const open = composing === b.id;
    add.textContent = open ? 'Close' : t.value.trim() ? 'Continue your note' : 'Add note';
    add.classList.toggle('pri', !open);
    add.setAttribute('aria-expanded', open);
    $('#composer').hidden = !open;
  };
  label();
  add.onclick = () => {
    composing = composing === b.id ? null : b.id;
    label();
    if (composing) t.focus();
  };
  t.oninput = () => draft.set(b.id + 'note', t.value);
  sel.onchange = () => {
    h.hidden = sel.value !== '+';
    if (!h.hidden) h.focus();
    else draft.set(b.id + 'chap', sel.value);
  };
  const target = async () => {
    if (sel.value !== '+') return sel.value;
    const id = db.uid();
    await commit(b.id, (r) => {
      keepFirst(r, firstOf(l));
      setItem(r, { id, k: 'chapter', title: h.value.trim(), text: '' });
    });
    return id;
  };
  $('#csave').onclick = async (e) => {
    const text = t.value.trim();
    if (!text && sel.value !== '+') {
      t.focus();
      return;
    }
    e.target.disabled = true;
    try {
      const chap = await target();
      if (text) await commit(b.id, (r) => setItem(r, { id: db.uid(), k: 'note', text, chap }));
      draft.set(b.id + 'note', '');
      draft.set(b.id + 'chap', chap);
      opened.add(chap);
      composing = null;
      t.blur();
      h.blur();
      render();
    } catch (x) {
      e.target.disabled = false;
    }
  };
  $('#cpic').onchange = async (e) => {
    const chap = await target();
    draft.set(b.id + 'chap', chap);
    opened.add(chap);
    for (const f of e.target.files)
      try {
        const data = await shrink(f),
          id = 'pic-' + db.uid();
        await commit(id, (r) => set(r, { data }), 'pic');
        await commit(b.id, (r) => setItem(r, { id: db.uid(), k: 'pic', pic: id, text: '', chap }));
      } catch (x) {
        toast('That picture could not be added.');
      }
    composing = null;
    render();
  };
  loadPics();
}
async function shrink(file) {
  const u = URL.createObjectURL(file);
  try {
    const im = new Image();
    im.src = u;
    await im.decode();
    const k = Math.min(1, 1400 / Math.max(im.width, im.height)),
      c = document.createElement('canvas');
    c.width = Math.round(im.width * k);
    c.height = Math.round(im.height * k);
    const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(im, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.8);
  } finally {
    URL.revokeObjectURL(u);
  }
}
function summaryTab(b) {
  $('#tab').innerHTML =
    '<h2 class="first">Mind map</h2><div id="draw"></div>' +
    [
      ['big', 'Claims'],
      ['changed', 'Verdict'],
      ['action', 'What I’ll do different'],
    ]
      .map(
        ([k, q]) =>
          `<label class="field" data-item="${k}">${q}<textarea rows="3" data-f="${k}">${esc(b[k])}</textarea></label>`,
      )
      .join('') +
    '<p class="mute" id="saved">Saves as you type.</p>';
  $$('[data-f]').forEach((t) => {
    let h;
    const f = t.dataset.f;
    const save = () => {
      clearTimeout(h);
      h = 0;
      pending.delete(save);
      const v = t.value.trim();
      if (v !== (book(b.id)?.[f] || ''))
        return commit(b.id, (r) => set(r, { [f]: v })).then(
          () => {
            const s = $('#saved');
            if (s) s.textContent = 'Saved.';
          },
          () => {},
        );
    };
    t.oninput = () => {
      clearTimeout(h);
      pending.add(save);
      h = setTimeout(save, 500);
    };
    t.onblur = () => {
      if (h) save();
    };
  });
  drawTab(b);
}
const pending = new Set();
const flushAll = () => {
  for (const f of [...pending]) f();
  editor?.flush();
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) flushAll();
});
addEventListener('pagehide', flushAll);

/* ---------- mind map (Excalidraw) ---------- */
let editor = null,
  drawMod;
const loadDraw = () =>
  (drawMod ??= new Promise((ok, no) => {
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = 'draw.css';
    l.onload = l.onerror = () => import('./draw.jsx').then(ok, no);
    document.head.append(l);
  }).catch((e) => {
    drawMod = null;
    throw e;
  }));
async function drawTab(b) {
  const id = 'draw-' + b.id,
    box = $('#draw');
  box.innerHTML = '<p class="mute">Opening the mind map…</p>';
  let m, w;
  try {
    [m, w] = await Promise.all([loadDraw(), db.get('big', id)]);
  } catch (e) {
    if (box.isConnected)
      box.innerHTML = '<p>The drawing tool could not load. Go online once and open this again.</p>';
    return;
  }
  if (!box.isConnected) return;
  const rec = w?.rec;
  const mine = (await db.all('big'))
    .map((x) => x[1].rec)
    .filter((r) => r.type === 'tpl' && !r.deleted)
    .sort((x, y) => x.name.localeCompare(y.name));
  if (!box.isConnected) return;
  if (rec && m.live(rec).length) {
    box.innerHTML =
      '<button class="preview" data-act="opendraw" aria-label="Open mind map"></button><div class="acts"><button class="btn pri" data-act="opendraw">Open and draw</button><button class="btn" data-act="keeptpl">Save as my template</button></div><div id="tplname"></div>';
    try {
      $('.preview').append(await m.preview(rec, isDark()));
    } catch (e) {
      $('.preview')?.remove();
    }
  } else
    box.innerHTML = `<p>Draw the book from memory, on one page.</p><div class="acts"><button class="btn pri" data-act="opendraw">Start empty</button><button class="btn" data-act="autodraw">Start from my notes</button></div>
    <h3>Templates</h3><div class="acts">${Object.entries(m.TEMPLATES)
      .map(([k, v]) => `<button class="btn" data-act="usetpl" data-k="${k}">${v[0]}</button>`)
      .join('')}</div>
    ${mine.length ? `<h3>My templates</h3>${mine.map((r) => `<div class="tline"><button class="btn" data-act="usemine" data-id="${r.id}">${esc(r.name)}</button><button class="more" data-act="deltpl" data-id="${r.id}">Delete</button></div>`).join('')}` : ''}`;
}
async function openDraw(b, start) {
  const m = await loadDraw(),
    id = 'draw-' + b.id,
    over = $('#over');
  if (start) await saveDraw(b, start);
  const w = await db.get('big', id);
  over.innerHTML = `<div class="top"><b>${esc(b.title)}</b><button class="btn pri" id="done">Done</button></div><div id="canvas"></div>`;
  over.hidden = false;
  document.body.classList.add('lock');
  editor = m.openEditor($('#canvas'), {
    rec: w?.rec,
    dark: isDark(),
    fresh: !!start,
    onSave: (d) => saveDraw(b, d),
  });
  $('#done').onclick = closeDraw;
  $('#done').focus();
}
async function closeDraw() {
  if (!editor) return;
  const e = editor;
  editor = null;
  try {
    await e.close();
  } catch (x) {}
  $('#over').hidden = true;
  $('#over').innerHTML = '';
  document.body.classList.remove('lock');
  render();
}
async function saveDraw(b, d) {
  const m = await loadDraw();
  let full;
  await commit(
    'draw-' + b.id,
    (r) => {
      const n = db.merge(r, { ts: {}, elements: d.elements, files: d.files || {} });
      r.elements = n.elements;
      r.files = n.files;
      full = r;
    },
    'draw',
  );
  const t = m.text(full);
  if (t !== (book(b.id)?.drawText || '')) await commit(b.id, (r) => set(r, { drawText: t }));
}

/* ---------- add and edit ---------- */
function formPage(id) {
  const b = id ? book(id) : null;
  if (id && !b) return go('#books');
  const v = b || { status: 'Reading', topics: [] };
  let rate = v.rating || 0,
    chosen = new Set(v.topics || []);
  // the iPhone calendar has no way to empty a date, so each one has its own button
  const day = (k, name) =>
    `<div class="field"><label for="d-${k}">${name}</label><button type="button" class="more" data-clear="${k}" aria-label="Clear the date: ${name}" ${v[k] ? '' : 'hidden'}>Clear</button><input type="date" id="d-${k}" name="${k}" value="${esc(v[k])}"></div>`;
  view.innerHTML = `<header class="bar1 formbar"><button class="btn" data-act="back">Cancel</button><h1>${b ? 'Edit book' : 'Add a book'}</h1><button class="btn pri" form="f">${b ? 'Save' : 'Add'}</button><p class="bad" id="err" role="alert"></p></header>${b ? '' : '<p class="mute">Reading on a Kindle? <a href="#kindle">Import your books and highlights</a></p>'}<form id="f" novalidate>
   <label class="field">Title<input type="text" name="title" required value="${esc(v.title)}" autocomplete="off"></label><p class="mute" id="dup" hidden></p>
   <label class="field">Author<input type="text" name="author" value="${esc(v.author)}" autocomplete="off" list="authors"></label><datalist id="authors">${[
     ...new Set(
       books()
         .map((x) => x.author)
         .filter(Boolean),
     ),
   ]
     .map((a) => `<option value="${esc(a)}">`)
     .join('')}</datalist>
   <div class="two"><label class="field">Status<select name="status">${STATUS.map((s) => `<option ${s === v.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label><div class="field">Rating<div class="rate" role="group" aria-label="Rating">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-r="${n}" aria-label="${n} star${n > 1 ? 's' : ''}">★</button>`).join('')}</div></div>
   ${day('started', 'Started')}${day('finished', 'Finished')}
   <label class="field">Pages<input type="text" name="pages" inputmode="numeric" pattern="[0-9]*" maxlength="5" value="${esc(v.pages || '')}" autocomplete="off"></label></div>
   <fieldset><legend>Themes and topics (choose as many as fit)</legend><div id="tp"></div></fieldset>
   ${b ? '<div class="acts"><button type="button" class="btn danger" data-act="delbook">Delete book</button></div>' : ''}</form>`;
  const f = $('#f'),
    paint = () =>
      $$('[data-r]').forEach((x) => {
        x.classList.toggle('on', +x.dataset.r <= rate);
        x.setAttribute('aria-pressed', +x.dataset.r === rate);
      });
  paint();
  $$('[data-clear]').forEach((x) => {
    const d = f[x.dataset.clear];
    d.oninput = d.onchange = () => (x.hidden = !d.value);
    x.onclick = () => {
      d.value = '';
      x.hidden = true;
    };
  });
  $('.rate').onclick = (e) => {
    const r = +e.target.dataset.r;
    if (r) {
      rate = r === rate ? 0 : r;
      paint();
    }
  };
  const tp = () => {
    $('#tp').innerHTML = themes()
      .map(
        (t) =>
          `<div class="tgroup"><b style="color:var(--ink)"><i class="pip" style="background:${t.color}"></i>${esc(t.name)}</b><div class="chips">${topicsIn(
            t.id,
          )
            .map(
              (k) =>
                `<button type="button" class="chip pick" style="--c:${t.color}" data-k="${k.id}" aria-pressed="${chosen.has(k.id)}">${esc(k.name)}</button>`,
            )
            .join('')}<button type="button" class="chip add" data-new="${t.id}">+ New</button></div></div>`,
      )
      .join('');
  };
  tp();
  $('#tp').onclick = (e) => {
    const k = e.target.dataset.k,
      n = e.target.dataset.new;
    if (k) {
      chosen.has(k) ? chosen.delete(k) : chosen.add(k);
      e.target.setAttribute('aria-pressed', chosen.has(k));
    }
    if (n) {
      const i = document.createElement('input');
      i.type = 'text';
      i.className = 'chipin';
      i.placeholder = 'Topic name';
      i.setAttribute('aria-label', 'New topic name');
      e.target.replaceWith(i);
      i.focus();
      let done = false;
      const ok = async () => {
        if (done) return;
        done = true;
        const name = i.value.trim();
        if (name) chosen.add(await addTopic(name, n));
        tp();
      };
      i.onblur = ok;
      i.onkeydown = (x) => {
        if (x.key === 'Enter') {
          x.preventDefault();
          ok();
        }
        if (x.key === 'Escape') {
          done = true;
          tp();
        }
      };
    }
  };
  f.title.oninput = () => {
    const d = books().find((x) => x.id !== id && fold(x.title) === fold(f.title.value.trim()));
    $('#dup').hidden = !d;
    if (d) $('#dup').innerHTML = `You already have <a href="#book/${d.id}">${esc(d.title)}</a>.`;
  };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const title = f.title.value.trim(),
      s = f.started.value,
      n = f.finished.value;
    if (!title) {
      $('#err').textContent = 'Write a title.';
      return;
    }
    if (s && n && n < s) {
      $('#err').textContent = 'The finish date is before the start date.';
      return;
    }
    const pg = f.pages.value.trim();
    if (pg && !/^\d{1,5}$/.test(pg)) {
      $('#err').textContent = 'Write the pages as a number.';
      return;
    }
    const o = {
        title,
        pages: +pg || 0,
        author: f.author.value.trim(),
        status: f.status.value,
        rating: rate,
        started: s,
        finished: n,
        topics: [...chosen],
      },
      bid = id || 'book-' + db.uid();
    try {
      await commit(bid, (r) => {
        if (r.learned && r.status !== o.status) set(r, { learned: false });
        for (const k in o)
          if (db.stable(r[k] ?? (k === 'pages' ? 0 : '')) !== db.stable(o[k])) set(r, { [k]: o[k] });
      });
    } catch (x) {
      return;
    }
    if (id && nav > 0) {
      history.back();
      return;
    }
    if (!id) askPersist();
    history.replaceState(null, '', '#book/' + bid);
    render();
    scrollTo(0, 0);
  };
}
async function addTopic(name, theme) {
  const d = topicList.find((t) => t.theme === theme && fold(t.name) === fold(name));
  if (d) return d.id;
  const id = 't' + db.uid();
  await commit('topics', (r) => setItem(r, { id, name, theme }), 'topics');
  return id;
}
const COLORS = [
  '#2f7d68',
  '#7a4fa3',
  '#c2512f',
  '#94701a',
  '#2c6aa8',
  '#5a7a24',
  '#b03a67',
  '#51606b',
  '#a03c3c',
  '#28797f',
];
function topicsPage() {
  const n = (k) => books().filter((b) => (b.topics || []).includes(k)).length;
  view.innerHTML = `<header class="bar1"><a class="back" href="#options">Options</a><h1>Themes and topics</h1></header><p class="mute">Tap a name to change it.</p>${themes()
    .map(
      (
        t,
      ) => `<section class="card"><div class="tline"><i class="pip big" style="background:${t.color}"></i><input type="text" class="ghost strong" data-name="${t.id}" value="${esc(t.name)}" aria-label="Theme name">${topicsIn(t.id).length ? '' : `<button class="btn" data-act="deltopic" data-id="${t.id}">Delete</button>`}</div>
   ${topicsIn(t.id)
     .map(
       (k) =>
         `<div class="tline"><input type="text" class="ghost" data-name="${k.id}" value="${esc(k.name)}" aria-label="Topic name"><small>${n(k.id)}</small><button class="btn" data-act="deltopic" data-id="${k.id}">Delete</button></div>`,
     )
     .join('')}
   <form class="tline" data-add="${t.id}"><input type="text" placeholder="New topic" aria-label="New topic in ${esc(t.name)}"><button class="btn">Add</button></form></section>`,
    )
    .join(
      '',
    )}<form class="tline" data-add=""><input type="text" placeholder="New theme" aria-label="New theme"><button class="btn pri">Add theme</button></form>`;
  $$('[data-name]').forEach(
    (i) =>
      (i.onchange = () => {
        const v = i.value.trim(),
          t = topic(i.dataset.name);
        if (!v) {
          i.value = t.name;
          return;
        }
        commit('topics', (r) => setItem(r, { id: t.id, name: v }), 'topics');
      }),
  );
  $$('[data-add]').forEach(
    (f) =>
      (f.onsubmit = async (e) => {
        e.preventDefault();
        const v = $('input', f).value.trim();
        if (!v) return;
        const th = f.dataset.add;
        if (th) await addTopic(v, th);
        else
          await commit(
            'topics',
            (r) =>
              setItem(r, { id: 't' + db.uid(), name: v, color: COLORS[themes().length % COLORS.length] }),
            'topics',
          );
        document.activeElement?.blur();
        topicsPage();
      }),
  );
}

/* ---------- Kindle ---------- */
let clips = null, // what was read from the file, until it is imported or left
  done = null;
const canWatch = () => 'showOpenFilePicker' in self;
function kindleTarget(k) {
  // the book chosen for this title: an id, 'new', 'skip', or '' while it is not clear
  if (k.pick !== undefined) return k.pick;
  return k.m.sure ? k.m.sure.id : k.m.maybe.length ? '' : 'new';
}
const kindlePlan = (k) => {
  const to = kindleTarget(k);
  return kindle.plan(k, to === 'new' ? null : book(to), db.now());
};
async function kindleRead(files) {
  const l = new Map();
  try {
    for (const f of files) {
      const buf = await f.arrayBuffer(),
        u = new Uint8Array(buf),
        code = u[0] === 255 && u[1] === 254 ? 'utf-16le' : 'utf-8';
      for (const k of kindle.read(new TextDecoder(code).decode(buf))) {
        const o = l.get(k.key);
        o ? o.clips.push(...k.clips) : l.set(k.key, k);
      }
    }
  } catch (e) {
    return toast('That file could not be read. Is the Kindle still connected?');
  }
  if (!l.size) return toast('No Kindle highlights found in that file.');
  const all = books();
  clips = [...l.values()].map((k) => ({ ...k, m: kindle.match(k, all) }));
  done = null;
  kindlePage();
  scrollTo(0, 0);
}
const kindleSelect = (k, n, full) => {
  const to = kindleTarget(k),
    first = [...new Set([book(to), k.m.sure, ...k.m.maybe, ...k.m.author].filter(Boolean))],
    opt = (b) => `<option value="${b.id}" ${b.id === to ? 'selected' : ''}>${esc(b.title)}</option>`,
    rest = full
      ? books()
          .filter((b) => !first.includes(b))
          .sort((a, b) => a.title.localeCompare(b.title))
      : [];
  return `<select data-k="${n}" aria-label="Where to put ${esc(k.title)}">${to === '' ? '<option value="" selected>Choose…</option>' : ''}<option value="new" ${to === 'new' ? 'selected' : ''}>Add as a new book</option><option value="skip" ${to === 'skip' ? 'selected' : ''}>Don’t import</option><optgroup label="Put into">${first.map(opt).join('')}${rest.map(opt).join('')}${full ? '' : '<option value="all">Another book…</option>'}</optgroup></select>`;
};
function kindleRow(k, n) {
  const to = kindleTarget(k),
    p = to === 'skip' || to === '' ? null : kindlePlan(k),
    names = new Map(
      [...(book(to)?.items || []), ...(p?.add || [])]
        .filter((i) => i.k === 'chapter')
        .map((i) => [i.id, i.title]),
    ),
    per = new Map();
  for (const i of p?.add || []) if (i.k !== 'chapter') per.set(i.chap, (per.get(i.chap) || 0) + 1);
  const hint =
    to === '' && k.m.maybe.length
      ? `Looks like <b>${esc(k.m.maybe[0].title)}</b>. Is it the same book?`
      : to === 'new' && k.m.author.length
        ? `You also have ${esc(k.m.author[0].title)}${k.m.author.length > 1 ? ' and others' : ''} by this author.`
        : '';
  return `<article class="card krow" data-row="${n}"><b>${esc(k.title)}</b><small>${esc(k.author)}</small>${hint ? `<p class="khint">${hint}</p>` : ''}<label class="inline">Goes to ${kindleSelect(k, n)}</label>
    <small>${p ? `${p.fresh ? `<b class="new">${num(p.fresh)} new</b>` : 'Nothing new'}${p.already ? ` · ${num(p.already)} already there` : ''}` : to === 'skip' ? 'Not imported' : `${num(k.clips.length)} highlights, waiting for your choice`}</small>${
      per.size
        ? `<details><summary>Where they go</summary><ul>${[...per].map(([c, q]) => `<li>${esc(names.get(c) || 'Chapter 1')} <small>${q}</small></li>`).join('')}</ul></details>`
        : ''
    }</article>`;
}
async function kindlePage() {
  const head =
    '<header class="bar1"><button class="back" data-act="back">Back</button></header><h1 class="large">Import from Kindle</h1>';
  if (done) {
    view.innerHTML = `${head}<section class="card big"><b>${num(done.n)}</b><span class="mute">new highlight${done.n === 1 ? '' : 's'} in ${done.books.length} book${done.books.length === 1 ? '' : 's'}</span></section><div class="acts"><button class="btn" data-act="kundo">Undo this import</button><button class="btn" data-act="kreset">Import another file</button></div><br>${done.books
      .map((x) => book(x.id))
      .filter(Boolean)
      .map((b) => row(b).replace(`#book/${b.id}"`, `#book/${b.id}/notes"`))
      .join('')}`;
    return;
  }
  if (!clips) {
    view.innerHTML = `${head}<p>Each highlight goes to its own book and chapter. You check everything before it is saved, and importing again never makes duplicates.</p>
    <section class="card"><h2>From the Kindle</h2><p>Connect it to a computer with its cable. Choose <b>My Clippings.txt</b>, in the <b>documents</b> folder of the Kindle.</p><div class="acts" id="kact">${canWatch() ? '<button class="btn pri" data-act="kpick">Choose the file</button>' : ''}<label class="btn ${canWatch() ? '' : 'pri'}" ${canWatch() ? 'hidden' : ''}>Choose the file<input type="file" id="kfile" accept=".txt,.html,.htm,text/plain,text/html" multiple hidden></label></div><p class="mute" id="kmem"></p></section>
    <section class="card"><h2>From the Kindle app</h2><p>Open a book, then its notebook, and export it. Save the file and choose it here. It holds one book, with its real chapter names.</p><label class="btn">Choose the exported file<input type="file" id="kapp" accept=".html,.htm,.txt,text/html,text/plain" multiple hidden></label></section>`;
    for (const i of $$('#kfile,#kapp')) i.onchange = () => i.files.length && kindleRead([...i.files]);
    const h = canWatch() && (await db.get('meta', 'kindle').catch(() => null));
    if (h && $('#kact')) {
      $('#kact').insertAdjacentHTML(
        'afterbegin',
        '<button class="btn pri" data-act="kagain">Check my Kindle</button>',
      );
      const pick = $('[data-act=kpick]');
      pick.classList.remove('pri');
      pick.textContent = 'Choose another file';
      $('#kmem').textContent = 'This browser remembers where your file is.';
    }
    return;
  }
  const rows = clips.map((k, n) => {
      const to = kindleTarget(k);
      return { n, k, to, p: to && to !== 'skip' ? kindlePlan(k) : null };
    }),
    group = (t, l) => (l.length ? `<h2>${t}</h2>${l.map((r) => kindleRow(r.k, r.n)).join('')}` : ''),
    unsure = (r) => !r.k.m.sure && r.k.m.maybe.length,
    plain = rows.filter((r) => !unsure(r)),
    none = (r) => r.p && !r.p.fresh,
    old = plain.filter(none),
    open = rows.filter((r) => r.to === '').length,
    go_ = rows.filter((r) => r.p?.fresh),
    total = go_.reduce((n, r) => n + r.p.fresh, 0);
  view.innerHTML = `${head}<p>Found ${clips.length} book${clips.length === 1 ? '' : 's'}. Nothing is saved yet.</p>${group('Please check', rows.filter(unsure))}${group(
    'In your library',
    plain.filter((r) => r.k.m.sure && !none(r)),
  )}${group(
    'Not in your library',
    plain.filter((r) => !r.k.m.sure && !none(r)),
  )}${old.length ? `<details class="kold"><summary>${old.length} with nothing new</summary>${old.map((r) => kindleRow(r.k, r.n)).join('')}</details>` : ''}
   <div class="kbar"><button class="btn pri" data-act="kimport" ${total ? '' : 'disabled'}>${total ? `Import ${num(total)} into ${go_.length} book${go_.length === 1 ? '' : 's'}` : 'Nothing new to import'}</button><button class="btn" data-act="kreset">Cancel</button>${open ? `<small>${open} waiting for your choice will be left out</small>` : ''}</div>`;
  $$('[data-k]', view).forEach((s) => {
    if (s.tagName !== 'SELECT') return;
    s.onchange = () => {
      const k = clips[s.dataset.k];
      if (s.value === 'all') {
        s.outerHTML = kindleSelect(k, s.dataset.k, true);
        const again = $(`select[data-k="${s.dataset.k}"]`);
        again.onchange = () => choose(k, again.value);
        again.focus();
        return;
      }
      choose(k, s.value);
    };
  });
  function choose(k, v) {
    k.pick = v;
    const y = scrollY;
    kindlePage();
    scrollTo(0, y);
  }
}
async function kindleImport() {
  const list = clips.filter((k) => !['', 'skip'].includes(kindleTarget(k))),
    res = { n: 0, books: [] };
  for (const k of list) {
    let to = kindleTarget(k);
    const isNew = to === 'new',
      look = kindlePlan(k);
    if (!look.fresh) continue;
    if (isNew) to = 'book-' + db.uid();
    const back = { id: to, isNew, ids: [], texts: [] };
    await commit(to, (r) => {
      // notes without a chapter stay in chapter 1, not in the first one that arrives
      if (items(r, 'note', 'quote', 'pic').length) keepFirst(r, firstOf(chapters(r)));
      // planned again on the record itself: two Kindle titles can go to one book
      const p = kindle.plan(k, r, db.now());
      if (isNew) set(r, { title: k.title, author: k.author, topics: [] });
      if (isNew || k.pick) set(r, { kindle: [...new Set([...(r.kindle || []), k.key])] });
      for (const i of p.add) {
        const t = db.now(),
          at = r.items.findIndex((o) => o.id === i.id),
          item = { made: t, ...i, ts: t };
        at < 0 ? r.items.push(item) : (r.items[at] = item);
        back.ids.push(i.id);
      }
      for (const u of p.update) {
        back.texts.push({ id: u.id, text: r.items.find((i) => i.id === u.id).text });
        setItem(r, u);
      }
      res.n += p.fresh;
    });
    res.books.push(back);
  }
  clips = null;
  done = res;
  askPersist();
  kindlePage();
  scrollTo(0, 0);
}

/* ---------- options ---------- */
let offline = 'checking',
  waiting = null;
function welcome() {
  view.innerHTML = `${note()}<h1>My books</h1><p>Your map appears here with your first book.</p><div class="stack"><a class="btn pri" href="#add">Add my first book</a><label class="btn">Load a backup file<input type="file" id="imp" accept=".json,application/json" hidden></label><a class="btn" href="#options">Connect sync</a></div>`;
  wireImport();
}
function wireImport() {
  const i = $('#imp');
  if (i)
    i.onchange = async () => {
      const f = i.files[0];
      if (!f) return;
      try {
        const n = await importData(JSON.parse(await f.text()));
        toast(n + ' books loaded.');
        go('#map');
      } catch (e) {
        toast('This is not a backup from this app.');
      }
    };
}
export async function importData(d) {
  if (d?.app !== 'book-notes' || !Array.isArray(d.records)) throw new Error('format');
  let n = 0;
  for (const r of d.records) {
    if (!r || !/^[\w-]+$/.test(r.id || '') || typeof r.ts !== 'object') continue;
    const s = db.storeOf(r.id);
    const w = await db.update(s, r.id, (old) => ({
      ...old,
      rec: old ? db.merge(old.rec, r) : r,
      dirty: true,
      rev: (old?.rev || 0) + 1,
    }));
    if (s === 'recs') recs.set(r.id, w);
    if (r.type === 'book' && !r.deleted) n++;
  }
  readTopics();
  await updateStatuses();
  sync.touched();
  return n;
}
async function exportData() {
  const records = [];
  for (const s of ['recs', 'big']) for (const [, w] of await db.all(s)) records.push(w.rec);
  const name = `book-notes-${new Date().toISOString().slice(0, 10)}.json`,
    file = new File([JSON.stringify({ app: 'book-notes', version: 1, records })], name, {
      type: 'application/json',
    });
  if (/iP(hone|ad)/.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
function optionsPage() {
  const c = sync.config();
  view.innerHTML = `<h1 class="large">Options</h1><section class="card"><label class="switch"><h2>Dark Mode</h2><input type="checkbox" role="switch" id="dark" ${isDark() ? 'checked' : ''}></label><p>Turn it off for the light version. Each device keeps its own choice.</p></section><section class="card"><h2>Themes and topics</h2><p>Rename, add or remove them.</p><a class="btn" href="#topics">Edit themes</a></section>${books().some((b) => b.example) ? '<section class="card"><h2>Example notes</h2><p>Removes the sample notes from every book. Your books, drawings and own notes stay.</p><button class="btn" data-act="clearex">Clear example notes</button></section>' : ''}
  
<section class="card"><h2>Kindle</h2><p>Brings in your highlights and notes, each one to its own book.</p><a class="btn" href="#kindle">Import from Kindle</a></section>
  <section class="card"><h2>Offline</h2><p id="off">${offText()}</p></section>
  <section class="card"><h2>Sync iPhone and PC</h2>${
    c
      ? `<p>Connected to <b>${esc(c.repo)}</b>.<br><span id="sst"></span></p><div class="acts"><button class="btn pri" data-act="sync">Sync now</button><button class="btn" data-act="unsync">Disconnect this device</button></div>`
      : `<p>Uses a free private GitHub repository. Do this once on each device.</p><form id="sf"><label class="field">Repository<input type="text" name="repo" placeholder="your-name/my-book-notes" autocapitalize="off" autocorrect="off" spellcheck="false" required></label><label class="field">Access key<input type="password" name="token" autocomplete="off" required></label><p class="bad" id="serr" role="alert"></p><button class="btn pri">Connect</button></form>`
  }</section>
  <section class="card"><h2>Backup</h2><p>One file with every book, note, picture and drawing.</p><div class="acts"><button class="btn" data-act="export">Save a backup</button><label class="btn">Load a backup<input type="file" id="imp" accept=".json,application/json" hidden></label></div></section><p class="mute">Version ${VERSION}</p>`;
  $('#dark').onchange = (e) => setDark(e.target.checked);
  wireImport();
  status();
  const f = $('#sf');
  if (f)
    f.onsubmit = async (e) => {
      e.preventDefault();
      const b = $('button', f);
      b.disabled = true;
      b.textContent = 'Connecting…';
      $('#serr').textContent = '';
      try {
        await sync.connect(f.repo.value, f.token.value);
        optionsPage();
      } catch (x) {
        b.disabled = false;
        b.textContent = 'Connect';
        $('#serr').textContent = x.message;
      }
    };
}
const offText = () =>
  ({
    checking: 'Preparing the offline copy…',
    ready: 'Ready. The app opens without internet on this device.',
    no: 'Not ready here. Open the app once with internet, from its own address.',
  })[offline];
function status() {
  const s = sync.state,
    d = $('#dot');
  d.dataset.k = s.kind;
  d.title = s.text;
  $('#dottext').textContent = s.kind === 'off' || s.kind === 'ok' ? '' : s.text;
  const t = $('#sst');
  if (t) t.textContent = s.text + (s.pending ? ` (${s.pending} waiting)` : '');
}
function askPersist() {
  navigator.storage?.persist?.().catch(() => {});
}
async function setupOffline() {
  if (!('serviceWorker' in navigator)) {
    offline = 'no';
    return;
  }
  const upd = () => {
    const e = $('#off');
    if (e) e.textContent = offText();
  };
  try {
    const had = !!navigator.serviceWorker.controller,
      r = await navigator.serviceWorker.register('sw.js');
    const ask = (w) => {
      waiting = w;
      const u = $('#update');
      u.hidden = false;
      u.onclick = () => {
        flushAll();
        setTimeout(() => waiting.postMessage('go'), 300);
      };
    };
    if (r.waiting && had) ask(r.waiting);
    r.onupdatefound = () => {
      const w = r.installing;
      w.onstatechange = () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller && r.active) ask(w);
      };
    };
    let rel = false;
    navigator.serviceWorker.oncontrollerchange = () => {
      if (had && !rel) {
        rel = true;
        location.reload();
      }
    };
    await navigator.serviceWorker.ready;
    offline = 'ready';
    upd();
  } catch (e) {
    offline = 'no';
    upd();
  }
}

/* ---------- actions ---------- */
const cur = () => book(parts()[1]);
const acts = {
  async kimport(e) {
    e.disabled = true;
    await kindleImport();
  },
  kreset() {
    clips = done = null;
    kindlePage();
    scrollTo(0, 0);
  },
  async kundo(e) {
    e.disabled = true;
    for (const x of done.books)
      await commit(x.id, (r) => {
        if (x.isNew) return set(r, { deleted: true });
        // removed for real, so the same file can be imported again
        for (const id of x.ids) setItem(r, { id, title: '', text: '', del: true });
        for (const t of x.texts) setItem(r, t);
      });
    clips = done = null;
    kindlePage();
    toast('Import undone.');
  },
  async kpick() {
    let h;
    try {
      [h] = await showOpenFilePicker({
        id: 'kindle',
        types: [
          {
            description: 'Kindle highlights',
            accept: { 'text/plain': ['.txt'], 'text/html': ['.html', '.htm'] },
          },
        ],
      });
    } catch (e) {
      return;
    }
    const f = await h.getFile();
    if (/\.txt$/i.test(f.name)) await db.put('meta', 'kindle', h).catch(() => {});
    await kindleRead([f]);
  },
  async kagain() {
    const h = await db.get('meta', 'kindle');
    try {
      if (
        (await h.queryPermission({ mode: 'read' })) !== 'granted' &&
        (await h.requestPermission({ mode: 'read' })) !== 'granted'
      )
        return;
      await kindleRead([await h.getFile()]);
    } catch (e) {
      toast('Your Kindle was not found. Connect it with its cable and try again.');
    }
  },
  back() {
    if (history.length > 1 && nav > 0) history.back();
    else go('#map');
  },
  // In one go, without waiting for the page to change: iPhone opens the keyboard only right after a tap.
  search() {
    if (parts()[0] !== 'books') {
      history.pushState(null, '', '#books');
      moved();
    }
    scrollTo(0, 0);
    $('#q').focus();
    $('#q').select();
  },
  pg(e) {
    page += +e.dataset.d;
    sel = null;
    render();
  },
  filter(e) {
    filter = e.dataset.v;
    booksPage();
  },
  opendraw() {
    openDraw(cur()).catch(() => toast('The drawing tool could not open.'));
  },
  async autodraw() {
    const b = cur(),
      l = [
        ...chapters(b)
          .filter((i) => i.title || i.text)
          .map((i) => i.title || i.text),
        ...items(b, 'note').map((i) => i.text),
      ].map((s) => (s.length > 90 ? s.slice(0, 88) + '…' : s));
    if (!l.length) return toast('Write a note or a chapter summary first.');
    const m = await loadDraw();
    await openDraw(b, { elements: m.fromNotes(b.title, l) });
  },
  async usetpl(e) {
    const b = cur(),
      m = await loadDraw();
    await openDraw(b, { elements: m.template(e.dataset.k, b.title) });
  },
  async usemine(e) {
    const b = cur(),
      t = (await db.get('big', e.dataset.id)).rec;
    await openDraw(b, { elements: structuredClone(t.elements), files: t.files });
  },
  async deltpl(e) {
    const id = e.dataset.id;
    await commit(id, (r) => set(r, { deleted: true }), 'tpl');
    render();
    toast('Template deleted.', async () => {
      await commit(id, (r) => set(r, { deleted: false }), 'tpl');
      render();
    });
  },
  keeptpl() {
    const b = cur(),
      el = $('#tplname');
    el.innerHTML =
      '<form class="tline"><input type="text" placeholder="Template name" aria-label="Template name" required><button class="btn pri">Save</button></form>';
    $('input', el).focus();
    $('form', el).onsubmit = async (x) => {
      x.preventDefault();
      const name = $('input', el).value.trim();
      if (!name) return;
      const w = await db.get('big', 'draw-' + b.id),
        m = await loadDraw();
      await commit(
        'draw-tpl-' + db.uid(),
        (r) => set(r, { name, elements: structuredClone(m.live(w.rec)), files: w.rec.files || {} }),
        'tpl',
      );
      el.innerHTML = '';
      toast('Saved. You will find it under Templates on any book without a drawing.');
    };
  },
  async delbook() {
    const id = parts()[1],
      t = book(id).title;
    await commit(id, (r) => set(r, { deleted: true }));
    history.replaceState(null, '', '#books');
    render();
    toast(`Deleted "${t}".`, async () => {
      await commit(id, (r) => set(r, { deleted: false }));
      render();
    });
  },
  async clearex() {
    const old = books()
      .filter((b) => b.example)
      .map((b) => structuredClone(b));
    for (const b of old)
      await commit(b.id, (r) => {
        r.items
          .filter((i) => !i.del && i.id.startsWith(b.id.slice(5) + '-'))
          .forEach((i) => setItem(r, { id: i.id, del: true }));
        set(r, {
          example: false,
          ...(r.ts.big === 1 ? { big: '' } : {}),
          ...(r.ts.action === 1 ? { action: '' } : {}),
        });
      });
    optionsPage();
    toast('Example notes cleared.', async () => {
      for (const k of old)
        await commit(k.id, (r) => {
          k.items.forEach((i) => setItem(r, { ...i, del: !!i.del }));
          set(r, { example: true, big: k.big, action: k.action });
        });
      optionsPage();
    });
  },
  edititem(e) {
    const b = cur(),
      i = b.items.find((x) => x.id === e.dataset.id),
      el = e.closest('.item');
    el.classList.add('editing');
    el.innerHTML = `${i.k === 'pic' ? `<img data-pic="${esc(i.pic)}" alt="">` : ''}<textarea rows="4" aria-label="Text" ${i.k === 'pic' ? 'placeholder="Caption"' : ''}>${esc(i.text)}</textarea><div class="acts"><button class="btn pri s">Save</button><button class="btn c">Cancel</button><button class="btn danger d">Delete</button></div>`;
    loadPics();
    const t = $('textarea', el);
    t.focus();
    const l = chapters(b);
    $('.acts', el).insertAdjacentHTML(
      'beforebegin',
      `<label class="inline">Chapter <select class="ec">${chapterOptions(l, chapterOf(i, l))}</select></label>`,
    );
    const end = () => {
      const y = scrollY;
      render();
      scrollTo(0, y);
    };
    $('.c', el).onclick = end;
    $('.s', el).onclick = async () => {
      const text = t.value.trim();
      if (!text && i.k !== 'pic') return t.focus();
      const chap = $('.ec', el).value;
      await commit(b.id, (r) => setItem(r, { id: i.id, text, chap }));
      opened.add(chap);
      end();
    };
    $('.d', el).onclick = async () => {
      await commit(b.id, (r) => setItem(r, { id: i.id, del: true }));
      end();
      toast('Deleted.', async () => {
        await commit(b.id, (r) => setItem(r, { id: i.id, del: false }));
        end();
      });
    };
  },
  editchapter(e) {
    const b = cur(),
      l = chapters(b),
      n = l.findIndex((x) => x.id === e.dataset.id),
      c = l[n],
      sec = e.closest('.chapter'),
      el = $('.cedit', sec);
    el.classList.add('editing');
    e.hidden = true;
    const sm = $('.summary', sec);
    if (sm) sm.hidden = true;
    el.innerHTML = `<input type="text" class="et" placeholder="Chapter name" aria-label="Chapter name" value="${esc(c.title)}"><textarea rows="4" placeholder="Close the book. What was the main point?" aria-label="Chapter summary">${esc(c.text)}</textarea><div class="acts"><button class="btn pri s">Save</button><button class="btn c">Cancel</button>${l.length > 1 ? '<button class="btn danger d">Delete chapter</button>' : ''}</div>`;
    const t = $('textarea', el);
    t.focus();
    const end = () => {
      const y = scrollY;
      render();
      scrollTo(0, y);
    };
    $('.c', el).onclick = end;
    $('.s', el).onclick = async () => {
      await commit(b.id, (r) =>
        setItem(r, {
          id: c.id,
          k: 'chapter',
          title: $('.et', el).value.trim(),
          text: t.value.trim(),
          del: false,
        }),
      );
      end();
    };
    const d = $('.d', el);
    if (d)
      d.onclick = async () => {
        await commit(b.id, (r) => setItem(r, { id: c.id, del: true }));
        end();
        toast('Chapter deleted. Its notes moved to chapter 1.', async () => {
          await commit(b.id, (r) => setItem(r, { id: c.id, del: false }));
          end();
        });
      };
  },
  async deltopic(e) {
    const t = topic(e.dataset.id);
    await commit('topics', (r) => setItem(r, { id: t.id, del: true }), 'topics');
    topicsPage();
    toast(`Deleted "${t.name}". No book was removed.`, async () => {
      await commit('topics', (r) => setItem(r, { id: t.id, del: false }), 'topics');
      topicsPage();
    });
  },
  toggle(e) {
    const sec = e.closest('.chapter'),
      open = !opened.has(e.dataset.id);
    open ? opened.add(e.dataset.id) : opened.delete(e.dataset.id);
    sec.classList.toggle('open', open);
    $('.inside', sec).hidden = !open;
    $('h2 button', sec).setAttribute('aria-expanded', open);
  },
  link() {
    const b = cur(),
      over = $('#over');
    over.hidden = false;
    document.body.classList.add('lock');
    over.innerHTML = `<div class="top"><b>Link another book</b><button class="btn" id="lx">Close</button></div><div class="pad"><label class="field">How are they connected? (optional)<input type="text" id="lw" placeholder="Both explain why we act without thinking"></label><input type="search" id="lq" placeholder="Find a book" aria-label="Find a book"><div id="ll"></div></div>`;
    const close = () => {
      over.hidden = true;
      over.innerHTML = '';
      document.body.classList.remove('lock');
      render();
    };
    $('#lx').onclick = close;
    const list = () => {
      const q = fold($('#lq').value.trim()),
        L = new Set((book(b.id).links || []).map((l) => l.id));
      $('#ll').innerHTML = books()
        .filter((x) => x.id !== b.id && (!q || fold(x.title + ' ' + x.author).includes(q)))
        .sort((x, y) => L.has(y.id) - L.has(x.id) || x.title.localeCompare(y.title))
        .slice(0, 40)
        .map(
          (x) =>
            `<button class="card row" data-l="${x.id}"><span class="bar" style="background:${colorOf(x)}"></span><span class="grow"><b>${esc(x.title)}</b><small>${L.has(x.id) ? 'Linked. Tap to remove the link' : esc(x.author)}</small></span></button>`,
        )
        .join('');
    };
    $('#lq').oninput = list;
    list();
    $('#ll').onclick = async (e) => {
      const id = e.target.closest('[data-l]')?.dataset.l;
      if (!id) return;
      const why = $('#lw').value.trim();
      const on = (book(b.id).links || []).some((l) => l.id === id);
      await commit(b.id, (r) =>
        set(r, { links: on ? r.links.filter((l) => l.id !== id) : [...(r.links || []), { id, why }] }),
      );
      on ? list() : close();
    };
  },
  sync() {
    sync.sync();
  },
  async unsync() {
    await sync.disconnect();
    optionsPage();
    toast('Disconnected. Your notes are still on this device.');
  },
  export() {
    exportData().catch(() => toast('The backup could not be saved.'));
  },
};
let nav = 0;
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-act]');
  if (a) {
    Promise.resolve(acts[a.dataset.act](a)).catch((x) => console.error(x));
    return;
  }
  const l = e.target.closest('a[href^="#"]');
  if (l) {
    if ('flash' in l.dataset) {
      flash = l.dataset.flash || null;
      query = '';
    }
    if ('replace' in l.dataset) {
      e.preventDefault();
      flushAll();
      history.replaceState(null, '', l.getAttribute('href'));
      const y = scrollY;
      render();
      scrollTo(0, y);
    } else if (l.getAttribute('href') === (location.hash || '#map')) {
      e.preventDefault();
      query = '';
      render();
    }
  }
});
async function moved() {
  nav++;
  flushAll();
  composing = null;
  if (parts()[0] !== 'kindle') clips = done = null;
  document.body.classList.remove('searching');
  if (editor) {
    await closeDraw();
  } else if (!$('#over').hidden) {
    $('#over').hidden = true;
    $('#over').innerHTML = '';
    document.body.classList.remove('lock');
  }
  render();
  if (!flash) scrollTo(0, 0);
}
addEventListener('hashchange', moved);
document.addEventListener('keydown', (e) => {
  if (e.key === '/' && !busy()) {
    e.preventDefault();
    acts.search();
  }
});
let rw = innerWidth,
  rt;
addEventListener('resize', () => {
  if (innerWidth === rw) return;
  rw = innerWidth;
  clearTimeout(rt);
  rt = setTimeout(() => {
    if ($('#map')) refresh();
  }, 150);
});

const up = $('#up');
addEventListener('scroll', () => up.classList.toggle('on', scrollY > innerHeight), { passive: true });
up.onclick = () =>
  scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });

/* ---------- start ---------- */
(async () => {
  await db.init();
  for (const [id, w] of await db.all('recs')) recs.set(id, w);
  const base = { id: 'topics', type: 'topics', ts: {}, items: defaults };
  const have = recs.get('topics')?.rec,
    m = have ? db.merge(base, have) : base;
  if (!have || db.stable(m.items) !== db.stable(have.items)) {
    const w = await db.update('recs', 'topics', (o) => ({
      ...o,
      rec: o ? db.merge(base, o.rec) : base,
      dirty: true,
      rev: (o?.rev || 0) + 1,
    }));
    recs.set('topics', w);
  }
  readTopics();
  await updateStatuses();
  render();
  await sync.start({
    status,
    changed: async (ids) => {
      await reload(ids);
      await updateStatuses();
      chan?.postMessage(ids);
      refresh();
    },
  });
  setupOffline();
  if (books().length) askPersist();
})().catch((e) => {
  console.error(e);
  view.innerHTML =
    '<h1>The app could not start</h1><p>Close it and open it again. Your notes have not been changed.</p>';
});
