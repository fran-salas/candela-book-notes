// Kindle import: reads the files, finds which book each highlight belongs to, and plans what to add.
// Nothing here touches the screen or the database, so it can be tested on its own.
import { fold } from './text.js';

const norm = (s) => fold(s).replace(/[^\p{L}\p{N}]+/gu, '');
const words = (s) =>
  fold(s)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
function hash(s) {
  let a = 0x811c9dc5,
    b = 0x1b873593;
  for (let i = 0; i < s.length; i++) {
    a = Math.imul(a ^ s.charCodeAt(i), 16777619);
    b = Math.imul(b ^ s.charCodeAt(i), 2246822519);
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

/* ---------- reading the files ---------- */
// "Title (Author)": the author is the last group in brackets
function titleLine(line) {
  const s = line.replace(/[\ufeff\u200b]/g, '').trim();
  if (!s.endsWith(')')) return { title: s, author: '' };
  let depth = 0;
  for (let i = s.length - 1; i > 0; i--) {
    if (s[i] === ')') depth++;
    if (s[i] === '(' && --depth === 0) return { title: s.slice(0, i).trim(), author: s.slice(i + 1, -1) };
  }
  return { title: s, author: '' };
}
// "Clear, James;Doe, Jane, MD" becomes "James Clear, Jane Doe"
const people = (s) =>
  s
    .split(';')
    .map((p) => {
      const [last, first] = p
        .split(',')
        .map((x) => x.trim())
        .filter((x) => x && !/^(md|m\.d\.|phd|ph\.d\.|jr\.?|sr\.?)$/i.test(x));
      return first ? first + ' ' + last : last;
    })
    .filter(Boolean)
    .join(', ');
const cleanTitle = (t) =>
  t
    .replace(/\s*[([][^)\]]*\b(edition|edici[oó]n)\b[^)\]]*[)\]]/gi, '')
    .replace(/(,\s*)?\b(\w+ )(edition|edici[oó]n)\b/gi, '')
    .replace(/[\s,;:]+$/, '')
    .trim();
const PAGE = /(?:page|p[áa]gina|pagina|seite)\s+(\d+)/i,
  LOC = /(?:location|loc\.|posici[óo]n|position|posizione|emplacement)\s+(\d+)(?:\s*-\s*(\d+))?/i;
const kindOf = (s) =>
  /bookmark|marcador|signet|lesezeichen|segnalibro/i.test(s)
    ? null
    : /\b(note|nota|notiz)\b/i.test(s)
      ? 'note'
      : 'quote';
function place(s) {
  const p = s.match(PAGE),
    l = s.match(LOC);
  return {
    page: p ? +p[1] : 0,
    loc: l ? +l[1] : 0,
    end: l ? +(l[2] || l[1]) : 0,
  };
}
function shelf() {
  const m = new Map();
  return {
    m,
    of(line, title, author) {
      const key = norm(line);
      if (!m.has(key))
        m.set(key, { key, title: cleanTitle(title) || title, author: people(author), clips: [] });
      return m.get(key);
    },
  };
}
// My Clippings.txt: every book mixed in one file, each entry with its own title line
function readText(text) {
  const s = shelf();
  for (const part of text.replace(/\r\n?/g, '\n').split(/^={6,}[ \t]*$/m)) {
    const lines = part.replace(/^[\s\ufeff]+/, '').split('\n'),
      info = lines[1] || '';
    if (!/^\s*-\s/.test(info)) continue;
    const kind = kindOf(info.split('|')[0]),
      body = lines.slice(2).join('\n').trim();
    if (!kind || !body || /^<.*(clipping limit|l[ií]mite)/i.test(body)) continue;
    const { title, author } = titleLine(lines[0]);
    if (title) s.of(lines[0], title, author).clips.push({ kind, text: body, ...place(info) });
  }
  return [...s.m.values()];
}
// The notebook exported by the Kindle app: one book, with its real chapter names
function readHtml(text) {
  const doc = new DOMParser().parseFromString(text, 'text/html'),
    get = (c) => doc.querySelector('.' + c)?.textContent.trim() || '',
    title = get('bookTitle');
  if (!title) return [];
  const s = shelf(),
    b = s.of(title + ' (' + get('authors') + ')', title, get('authors'));
  let section = '',
    info = '';
  for (const e of doc.querySelectorAll('.sectionHeading,.noteHeading,.noteText')) {
    const t = e.textContent.replace(/\s+/g, ' ').trim();
    if (e.classList.contains('sectionHeading')) section = t;
    else if (e.classList.contains('noteHeading')) info = t;
    else if (t && info) {
      const kind = kindOf(info.split(/[-–]/)[0]);
      if (kind) b.clips.push({ kind, text: t, section, ...place(info) });
      info = '';
    }
  }
  return [...s.m.values()];
}
export function read(text) {
  const l = /class=["']?bookTitle/i.test(text) ? readHtml(text) : readText(text);
  return l.filter((b) => b.clips.length);
}

/* ---------- which book is it? ---------- */
// one letter more or less, as in Macdonald and Mcdonald
const close = (a, b) => {
  if (a === b) return true;
  const [s, l] = a.length < b.length ? [a, b] : [b, a];
  if (s.length < 6 || l.length !== s.length + 1) return false;
  let i = 0;
  while (i < s.length && s[i] === l[i]) i++;
  return s.slice(i) === l.slice(i + 1);
};
const names = (s) =>
  String(s || '')
    .split(/,|;| y | and | & /)
    .map(words)
    .filter((w) => w.length);
// The surname of one has to appear in the other. First names alone are not enough.
const sameAuthor = (a, b) =>
  names(a).some((x) =>
    names(b).some((y) => {
      const in_ = (w, l) => (l.length > 1 ? l.slice(1) : l).some((z) => close(w, z));
      return in_(x.at(-1), y) || in_(y.at(-1), x);
    }),
  );
const main = (t) => cleanTitle(t).split(/\s*[:–—]\s+|:\s*/)[0];
export function match(k, books) {
  const known = books.filter((b) => (b.kindle || []).includes(k.key));
  if (known.length === 1) return { sure: known[0], maybe: [], author: [] };
  const kf = norm(cleanTitle(k.title)),
    km = norm(main(k.title)),
    kw = words(cleanTitle(k.title)),
    sure = [],
    maybe = [],
    author = [];
  for (const b of books) {
    const bf = norm(cleanTitle(b.title)),
      bm = norm(main(b.title)),
      bw = words(cleanTitle(b.title)),
      same = sameAuthor(k.author, b.author),
      unknown = !k.author || !b.author;
    const equal = kf === bf || (km === bm && (kf === km || bf === bm)),
      [short, long] = kw.length < bw.length ? [kw, bw] : [bw, kw],
      starts = short.length >= 3 && short.every((w, i) => w === long[i]);
    const A = new Set(kw),
      B = new Set(bw),
      both = [...A].filter((w) => B.has(w)).length,
      like = both / (A.size + B.size - both),
      inside = B.size >= 3 && both === B.size;
    if (equal && (same || unknown)) sure.push(b);
    else if (starts && same) sure.push(b);
    else if (equal || (starts && unknown) || (same && (like >= 0.5 || inside)) || (unknown && like >= 0.75))
      maybe.push(b);
    else if (same) author.push(b);
  }
  if (sure.length === 1) return { sure: sure[0], maybe: [], author };
  return { sure: null, maybe: [...sure, ...maybe], author };
}

/* ---------- chapters ---------- */
const UNITS =
  'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(
    ' ',
  );
const UNO =
  'uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve veinte'.split(
    ' ',
  );
const ORD = 'primero segundo tercero cuarto quinto sexto septimo octavo noveno decimo'.split(' ');
function number(w) {
  w = fold(w).replace(/[^\p{L}\p{N}-]/gu, '');
  if (/^\d{1,3}$/.test(w)) return +w;
  for (const l of [UNITS, UNO, ORD]) if (l.includes(w)) return l.indexOf(w) + 1;
  const [a, b] = w.split('-'),
    t = { twenty: 20, thirty: 30, forty: 40, fifty: 50 }[a];
  if (t) return t + (b ? UNITS.indexOf(b) + 1 : 0);
  if (/^[ivxl]+$/.test(w)) {
    const v = { i: 1, v: 5, x: 10, l: 50 };
    return [...w].reduce((n, c, i) => n + (v[w[i + 1]] > v[c] ? -v[c] : v[c]), 0);
  }
  return 0;
}
const tidy = (s) => s.replace(/\s+/g, ' ').trim();
// A heading is often highlighted together with the first lines under it. Keep the name short.
function shorten(s) {
  const t = tidy(s).replace(/^[\s:.·–—-]+/, '');
  const caps = t.match(/^(?:[^\sa-záéíóúñü]+(?:\s+|$)){2,}/);
  if (caps && caps[0].trim().length > 5 && caps[0].length < 120)
    return caps[0].replace(/\s+\S$/, '').trim() || caps[0].trim();
  if (t.length <= 90) return t;
  return t.slice(0, 80).replace(/\s+\S*$/, '') + '…';
}
const WORD = /^\W*(chapter|cap[ií]tulo|chapitre|kapitel|part|parte)\s+([\p{L}\p{N}-]+)(.*)$/isu;
const FRONT =
  /^\W*(introduction|introducci[oó]n|prologue|pr[oó]logo|preface|prefacio|foreword|epilogue|ep[ií]logo|conclusion|conclusi[oó]n|afterword)\b(.*)$/isu;
// A heading that says "chapter", "part", "introduction"... by itself
function spoken(t) {
  let m = t.match(WORD);
  if (m && /^\p{Lu}/u.test(m[1]) && t.length < 400) {
    const n = number(m[2]),
      up = m[1] === m[1].toUpperCase(),
      rest = tidy(m[3]);
    // "Part of me thinks..." and "Chapter 3 explains why..." are sentences, not headings
    if (n && (up || !rest || /^[:.·–—-]/.test(rest) || /^[^\p{L}]*\p{Lu}/u.test(rest))) {
      // "PART 1 This Thing Called Sleep CHAPTER 1"
      const inner = rest.match(/^(.*?)\s*\b(chapter|cap[ií]tulo)\s+([\p{L}\p{N}-]+)\W*$/iu);
      if (inner && number(inner[3])) return spoken(`${inner[2]} ${inner[3]}: ${inner[1]}`);
      const part = /^part/i.test(m[1]),
        name = m[1][0].toUpperCase() + m[1].slice(1).toLowerCase(),
        s = shorten(rest);
      return { key: (part ? 'p' : 'c') + n, n, part, title: `${name} ${n}` + (s ? ' · ' + s : ''), rest, s };
    }
  }
  m = t.match(FRONT);
  if (m && /^\p{Lu}/u.test(m[1]) && t.length < 200) {
    const rest = tidy(m[2]);
    if (!rest || /^:/.test(rest) || /^[^\p{L}]*\p{Lu}[^.]*$/u.test(rest)) {
      const s = shorten(rest),
        end = /^(ep|con|aft)/i.test(fold(m[1]));
      return {
        key: 'f' + fold(m[1]).slice(0, 5),
        n: end ? 1000 : 0,
        title: m[1][0].toUpperCase() + m[1].slice(1).toLowerCase() + (s ? ' · ' + s : ''),
        rest,
        s,
      };
    }
  }
  return null;
}
// "3 Building a Better Brain" or "3. Building...", when the numbers go up through the book
function counted(clips) {
  let best = null;
  for (const style of [/^(\d{1,2})\s+([\p{Lu}¿¡“"‘'].*)$/su, /^(\d{1,2})\.\s+([\p{Lu}¿¡“"‘'].*)$/su]) {
    const all = clips
      .map((c, i) => ({ c, i, m: c.kind === 'quote' && c.text.length < 400 && c.text.match(style) }))
      .filter((x) => x.m && +x.m[1]);
    // longest run of increasing numbers
    const run = all.map(() => 1),
      from = all.map(() => -1);
    for (let i = 0; i < all.length; i++)
      for (let j = 0; j < i; j++)
        if (+all[j].m[1] < +all[i].m[1] && run[j] + 1 > run[i]) {
          run[i] = run[j] + 1;
          from[i] = j;
        }
    const list = [];
    for (let i = run.indexOf(Math.max(...run)); i >= 0 && all[i]; i = from[i]) list.unshift(all[i]);
    if (!list.length) continue;
    const span = list.at(-1).c.pos - list[0].c.pos;
    if (list.length === 1) {
      const w = list[0].m[2].split(/\s+/).slice(0, 3);
      if (w.length < 2 || w.filter((x) => /^[^\p{L}]*\p{Lu}/u.test(x)).length < 2) continue;
    } else if (span / (list.length - 1) < 25) continue; // a numbered list inside one chapter
    if (!best || list.length > best.list.length || (list.length === best.list.length && span > best.span))
      best = { list, span };
  }
  const out = new Map();
  for (const { i, m } of best?.list || []) {
    const s = shorten(m[2]);
    out.set(i, { key: 'c' + +m[1], n: +m[1], title: `Chapter ${+m[1]} · ${s}`, rest: m[2], s });
  }
  return out;
}
function headings(clips) {
  const out = new Map();
  let parts = new Map();
  clips.forEach((c, i) => {
    const h = c.kind === 'quote' && !c.section && spoken(c.text);
    if (h) (h.part ? parts : out).set(i, h);
  });
  if (![...out.values()].some((h) => h.key[0] === 'c')) for (const [i, h] of counted(clips)) out.set(i, h);
  // parts only count as chapters in a book with no chapter headings at all
  if (![...out.values()].some((h) => h.key[0] === 'c')) {
    for (const [i, h] of parts) out.set(i, h);
    parts = new Map();
  }
  // the same number twice with another name: numbering that starts again in every part
  const seen = new Map();
  for (const i of [...out.keys()].sort((a, b) => a - b)) {
    const h = out.get(i),
      id = norm(h.s).slice(0, 10),
      old = seen.get(h.key);
    if (!old) seen.set(h.key, [id]);
    else if (!old.some((o) => o.startsWith(id) || id.startsWith(o))) {
      old.push(id);
      h.key += '-' + id;
      h.again = true;
    }
  }
  return { out, parts };
}
const titleKey = (t) => spoken(t)?.key || (t.match(/^\s*(\d{1,2})[.\s]/) ? 'c' + +t.match(/\d+/)[0] : '');

/* ---------- what to add ---------- */
// Selecting again on a Kindle keeps both versions. Keep the longer one of two that overlap.
function unique(clips) {
  const l = clips.map((c) => ({ ...c, n: norm(c.text), pos: c.loc || c.page * 16 })).filter((c) => c.n);
  const keep = [];
  for (const c of [...l].sort((a, b) => b.n.length - a.n.length)) {
    const twin = keep.some(
      (o) => o.kind === c.kind && o.n.includes(c.n) && (o.n === c.n || Math.abs(o.pos - c.pos) < 30),
    );
    if (!twin) keep.push(c);
  }
  return l
    .filter((c) => keep.includes(c))
    .map((c, i) => [c, i])
    .sort((a, b) => a[0].pos - b[0].pos || a[1] - b[1])
    .map((x) => x[0]);
}
// Returns the new items for a book, and how many highlights it already had.
export function plan(k, book, now) {
  const id = book?.id || 'new',
    items = book?.items || [],
    live = items.filter((i) => !i.del),
    had = items.filter((i) => ['quote', 'note'].includes(i.k) && i.text).map((i) => ({ i, n: norm(i.text) })),
    chapters = live.filter((i) => i.k === 'chapter').sort((a, b) => (a.made || a.ts) - (b.made || b.ts)),
    clips = unique(k.clips),
    { out: heads, parts } = headings(clips),
    add = [],
    update = [],
    made = new Map();
  let already = 0,
    fresh = 0;
  const order = chapters.map((c) => ({
    id: c.id,
    at: c.made || c.ts,
    key: titleKey(c.title || ''),
    title: c.title || '',
  }));
  const rank = (key) =>
    key[0] === 'c'
      ? parseFloat(key.slice(1))
      : key === 'fepilo' || key === 'fconcl' || key === 'fafter'
        ? 1000
        : key[0] === 'f'
          ? 0
          : NaN;
  function chapter(key, title, n) {
    if (made.has(key)) return { id: made.get(key), isNew: false };
    const cid = 'kn-ch-' + hash(id + key),
      // an undone import leaves an empty mark behind, which does not count
      old =
        items.find((i) => i.id === cid && (!i.del || i.title || i.text)) ||
        order.find((c) => c.key && c.key === key) ||
        order.find((c) => norm(c.title) && norm(c.title) === norm(title));
    if (old) {
      made.set(key, old.id);
      return { id: old.id, isNew: false };
    }
    // keep the order of the book: before the first chapter with a higher number
    let at = Math.max(now, ...order.map((c) => c.at)) + 1;
    if (key !== 'loose') {
      const next = order.findIndex((c) => c.key && rank(c.key) > n);
      if (next >= 0) at = next ? (order[next - 1].at + order[next].at) / 2 : order[0].at - 1;
    }
    order.push({ id: cid, at, key: key.startsWith('b') ? 'c' + n : key, title });
    order.sort((a, b) => a.at - b.at);
    add.push({ id: cid, k: 'chapter', title, text: '', made: at });
    made.set(key, cid);
    return { id: cid, isNew: true };
  }
  // where each highlight belongs: the last heading before it, or the chapter of the last one already filed
  const twins = clips.map((c) => {
    const nid = 'kn-' + hash(id + c.kind + c.n),
      same =
        had.find((h) => h.i.id === nid || h.n === c.n) ||
        had.find((h) => h.n.length > c.n.length && c.n.length > 12 && h.n.includes(c.n)),
      shorter =
        !same &&
        had.find(
          (h) =>
            h.i.id.startsWith('kn-') &&
            h.i.k === c.kind &&
            !h.i.del &&
            h.n.length > 12 &&
            c.n.includes(h.n) &&
            Math.abs((h.i.loc || 0) - c.pos) < 30,
        );
    return { nid, same, shorter };
  });
  const filed = (t) => {
    const c = t && (t.same || t.shorter)?.i;
    return c && !c.del && chapters.some((x) => x.id === c.chap) ? c.chap : null;
  };
  let now_ = null,
    waiting = [];
  const first = [...heads.entries()].sort((a, b) => a[0] - b[0])[0];
  const home = () => {
    if (now_) return now_;
    if (first)
      return chapter('b' + first[1].key, 'Before ' + first[1].title.split(' · ')[0], (first[1].n || 0) - 0.5)
        .id;
    return chapter('loose', 'Kindle highlights').id;
  };
  const put = (c, t, x = {}) => {
    add.push({
      id: t.nid,
      k: c.kind,
      text: c.text,
      chap: home(),
      loc: c.pos,
      ...(c.kind === 'quote' && (c.page || c.loc)
        ? { title: c.page ? 'Page ' + c.page : 'Location ' + c.loc }
        : {}),
      ...x,
    });
    fresh++;
  };
  clips.forEach((c, i) => {
    const t = twins[i],
      h = heads.get(i);
    if (c.section) {
      const s = spoken(c.section) || {},
        n = c.section.match(/^(\d{1,2})[.\s]/);
      now_ = chapter(
        s.key || (n ? 'c' + +n[1] : 't' + norm(c.section)),
        tidy(c.section),
        s.n ?? (n ? +n[1] : NaN),
      ).id;
    }
    if (h) {
      const ch = chapter(h.key, h.title, h.again ? NaN : h.n);
      now_ = ch.id;
      for (const p of waiting) put(p.c, p.t, { head: true, title: '' });
      waiting = [];
      // the lines highlighted together with the heading are kept as a highlight
      if (ch.isNew && h.rest.length > h.s.length + 12 && !t.same) put(c, t);
      return;
    }
    if (parts.has(i)) {
      // shown as a headline above the chapter that follows
      if (t.same) already++;
      else waiting.push({ c, t });
      return;
    }
    for (const p of waiting) put(p.c, p.t, { head: true, title: '' });
    waiting = [];
    now_ = filed(t) || now_;
    if (t.same) already++;
    else if (t.shorter) {
      update.push({ id: t.shorter.i.id, text: c.text });
      fresh++;
    } else {
      const caps =
        c.kind === 'quote' &&
        c.text.length > 8 &&
        c.text.length < 100 &&
        c.text === c.text.toUpperCase() &&
        /\p{Lu}{3}/u.test(c.text) &&
        / /.test(c.text);
      put(c, t, caps ? { head: true, title: '' } : {});
    }
  });
  for (const p of waiting) put(p.c, p.t, { head: true, title: '' });
  // no empty chapters: only the ones that received something
  const used = new Set(add.map((i) => i.chap));
  return {
    add: add.filter((i) => i.k !== 'chapter' || used.has(i.id)),
    update,
    fresh,
    already,
  };
}
