const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const LINE = 14, // height of a line of text
  EDGE = 5; // space between the map and the edge of the screen
let ruler;
/** Width of a text in pixels, as the browser will draw it. */
function width(s, bold) {
  ruler ??= document.createElement('canvas').getContext('2d');
  ruler.font = `${bold ? '600 13px' : '12.5px'} ${getComputedStyle(document.body).fontFamily}`;
  return ruler.measureText(s).width;
}
/** Splits a name into lines no wider than `max` pixels. Past the last line it ends in "…". */
export function wrap(s, max, lines, bold) {
  const fits = (t) => width(t, bold) <= max,
    cut = (t) => {
      while (t && !fits(t + '…')) t = t.slice(0, -1);
      return t.replace(/[\s,.:;&-]+$/, '') + '…';
    };
  const out = [''];
  for (const w of s.trim().split(/\s+/)) {
    const l = out.at(-1);
    if (!l || fits(l + ' ' + w)) out[out.length - 1] = l ? l + ' ' + w : w;
    else out.push(w);
  }
  if (out.length > lines) {
    const rest = out.slice(lines - 1).join(' ');
    out.length = lines;
    out[lines - 1] = cut(rest);
  }
  // one long word may go a little over before it is cut
  return out.map((l) => (width(l, bold) <= max * 1.3 ? l : cut(l)));
}
const n1 = (n) => n.toFixed(1);
// The outline is a text of its own, behind: drawn together, Safari lets each letter eat into the one before.
const label = (x, y, lines, cls = '') => {
  const t = lines.map((l, i) => `<tspan x="${n1(x)}" dy="${i ? LINE : 0}">${esc(l)}</tspan>`).join('');
  return ['halo', '']
    .map(
      (h) =>
        `<text class="${h} ${cls}"${h ? ' aria-hidden="true"' : ''} x="${n1(x)}" y="${n1(y)}">${t}</text>`,
    )
    .join('');
};
/** A dot with its name. `up` puts the name above it, so names on the top half point out of the circle. */
function spot(key, name, lines, r, bold) {
  const half = Math.max(r, ...lines.map((l) => width(l, bold) / 2)),
    tall = lines.length * LINE + 4;
  return { key, name, lines, r, half, tall, x: 0, y: 0, up: false };
}
const boxOf = (s, gap = 0) => [
  s.x - s.half - gap,
  s.y - s.r - (s.up ? s.tall : 0) - gap,
  s.x + s.half + gap,
  s.y + s.r + (s.up ? 0 : s.tall) + gap,
];
const overlap = (a, b) => {
  const x = Math.min(a[2], b[2]) - Math.max(a[0], b[0]),
    y = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
  return x > 0 && y > 0 ? [x, y] : null;
};
const node = (s, color, inner, cls) =>
  `<g data-n="${esc(s.key)}" class="${cls}" tabindex="0" role="button" aria-label="${esc(s.name)}"><circle class="hit" cx="${n1(s.x)}" cy="${n1(s.y)}" r="${Math.max(s.r + 4, 24)}"/><circle class="dot" cx="${n1(s.x)}" cy="${n1(s.y)}" r="${n1(s.r)}" fill="${color}"/>${inner ? `<text class="num" x="${n1(s.x)}" y="${n1(s.y + 5)}">${inner}</text>` : ''}${label(s.x, s.up ? s.y - s.r - 7 - (s.lines.length - 1) * LINE : s.y + s.r + LINE, s.lines)}</g>`;
const curve = (a, b, c, k) =>
  `M${n1(a.x)},${n1(a.y)}Q${n1(((a.x + b.x) / 2) * (1 - k) + c[0] * k)} ${n1(((a.y + b.y) / 2) * (1 - k) + c[1] * k)} ${n1(b.x)},${n1(b.y)}`;
const svg = (w, h, body, title) =>
  `<svg viewBox="0 0 ${n1(w)} ${n1(h)}" width="${n1(w)}" height="${n1(h)}" role="group" aria-label="${esc(title)}">${body}</svg>`;
/** Puts the spots on a circle around 0,0: the widest that fits with all the names inside w × h. */
function circle(spots, w, h, from, most = 320) {
  const at = spots.map((s, i) => from + (i / spots.length) * 2 * Math.PI);
  let R = most;
  spots.forEach((s, i) => {
    s.up = Math.sin(at[i]) < -0.3;
    const c = Math.abs(Math.cos(at[i])),
      v = Math.abs(Math.sin(at[i]));
    if (c > 0.05) R = Math.min(R, (w / 2 - EDGE - s.half) / c);
    if (v > 0.05) R = Math.min(R, (h / 2 - EDGE - s.r - s.tall) / v);
  });
  R = Math.max(R, 90);
  spots.forEach((s, i) => {
    s.x = R * Math.cos(at[i]);
    s.y = R * Math.sin(at[i]);
  });
  return R;
}
const shift = (spots, x, y) =>
  spots.forEach((s) => {
    s.x += x;
    s.y += y;
  });

export function home(w, h, themes, books, themesOf) {
  const pair = {},
    n = {};
  for (const b of books) {
    const l = themesOf(b);
    l.forEach((x, i) => {
      n[x] = (n[x] || 0) + 1;
      l.slice(i + 1).forEach((y) => {
        const k = [x, y].sort().join('|');
        pair[k] = (pair[k] || 0) + 1;
      });
    });
  }
  const most = Math.max(1, ...Object.values(n)),
    big = Math.max(24, Math.min(38, w / 12.5)),
    thick = Math.max(1, ...Object.values(pair)),
    S = themes.map((t) =>
      spot(
        t.id,
        `${t.name}, ${n[t.id] || 0} books`,
        wrap(t.name, 92, 2, true),
        16 + (big - 16) * Math.sqrt((n[t.id] || 0) / most),
        true,
      ),
    ),
    R = circle(S, w, h, -Math.PI / 2),
    B = S.map((s) => boxOf(s)),
    top = Math.min(-R, ...B.map((b) => b[1])) - EDGE,
    bottom = Math.max(R, ...B.map((b) => b[3])) + EDGE,
    cx = w / 2,
    cy = -top;
  shift(S, cx, cy);
  const P = Object.fromEntries(S.map((s) => [s.key, s])),
    col = (id) => themes.find((t) => t.id === id)?.color;
  let defs = '',
    lines = '';
  for (const [k, c] of Object.entries(pair)) {
    const [a, b] = k.split('|');
    if (!P[a] || !P[b]) continue;
    defs += `<linearGradient id="g-${a}-${b}" gradientUnits="userSpaceOnUse" x1="${n1(P[a].x)}" y1="${n1(P[a].y)}" x2="${n1(P[b].x)}" y2="${n1(P[b].y)}"><stop stop-color="${col(a)}"/><stop offset="1" stop-color="${col(b)}"/></linearGradient>`;
    lines += `<path d="${curve(P[a], P[b], [cx, cy], 0.45)}" stroke="url(#g-${a}-${b})" style="stroke-width:${n1(1 + Math.min(c * 2, 8 * (c / thick) + 1))}px"/>`;
  }
  return svg(
    w,
    bottom - top,
    `<defs>${defs}</defs><circle class="ring" cx="${n1(cx)}" cy="${n1(cy)}" r="${n1(R)}"/><g class="lines soft">${lines}</g>${label(cx, cy + 5, [books.length + (books.length === 1 ? ' book' : ' books')], 'mid')}${themes.map((t, i) => node(S[i], t.color, String(n[t.id] || 0), 'theme')).join('')}`,
    'Map of themes',
  );
}
export function theme(w, h, t, topics, books, colorOf) {
  // only the topics of the books on this page: the rest would be names without a line
  const used = topics.filter((k) => books.some((b) => b.topics.includes(k.id))),
    A = {},
    small = w < 520;
  used.forEach((k, i) => (A[k.id] = ((i + 0.5) / used.length) * 2 * Math.PI));
  // books sit near their topics, which keeps the lines short
  const ang = (b) => {
    let x = 0,
      y = 0;
    for (const k of b.topics)
      if (k in A) {
        x += Math.cos(A[k]);
        y += Math.sin(A[k]);
      }
    return (Math.atan2(y, x) + 2 * Math.PI) % (2 * Math.PI);
  };
  const order = books
      .map((b) => [ang(b), b])
      .sort((a, b) => a[0] - b[0])
      .map((x) => x[1]),
    dot = small ? 12 : 14,
    S = order.map((b) => spot(b.id, b.title, wrap(b.title, small ? 80 : 104, 3), dot)),
    T = used.map((k) =>
      spot(k.id, 'Topic ' + k.name, wrap(k.name, small ? 84 : 104, 2, true), small ? 7 : 9, true),
    ),
    C = Object.fromEntries(T.map((s) => [s.key, s])),
    owners = T.map((s) => S.filter((_, i) => order[i].topics.includes(s.key)));
  // topics move apart, and away from the books and their names, until no name is covered
  const settle = (R) => {
    const walls = S.map((s) => boxOf(s, 3));
    T.forEach((s, i) => {
      const o = owners[i],
        k = T.length > 1 ? 0.5 : 0;
      s.x = (o.reduce((q, b) => q + b.x, 0) / o.length) * 0.35 + R * k * 0.65 * Math.cos(A[s.key]);
      s.y =
        (o.reduce((q, b) => q + b.y, 0) / o.length) * 0.35 + R * k * 0.65 * Math.sin(A[s.key]) - s.tall / 2;
    });
    for (let step = 0; step < 220; step++) {
      let moved = false;
      const push = (s, o, mine, both) => {
        const hit = overlap(boxOf(s, 3), mine);
        if (!hit) return;
        moved = true;
        const f = both ? 0.55 : 0.8;
        const dx = s.x - (mine[0] + mine[2]) / 2 || 0.1,
          dy = (boxOf(s)[1] + boxOf(s)[3]) / 2 - (mine[1] + mine[3]) / 2 || 0.1;
        if (hit[0] < hit[1]) {
          s.x += Math.sign(dx) * hit[0] * f;
          if (both) o.x -= Math.sign(dx) * hit[0] * f;
        } else {
          s.y += Math.sign(dy) * hit[1] * f;
          if (both) o.y -= Math.sign(dy) * hit[1] * f;
        }
      };
      T.forEach((s, i) => {
        for (const o of T.slice(i + 1)) push(s, o, boxOf(o, 3), true);
        for (const b of walls) push(s, null, b, false);
        const far = Math.hypot(s.x, s.y + s.tall / 2),
          max = R - 16;
        if (far > max) {
          s.x *= max / far;
          s.y = (s.y + s.tall / 2) * (max / far) - s.tall / 2;
        }
      });
      if (!moved) break;
    }
    const all = [...S, ...T].map((s) => boxOf(s));
    let bad = 0;
    all.forEach((a, i) => {
      for (const b of all.slice(i + 1)) {
        const o = overlap(a, b);
        if (o) bad += o[0] * o[1];
      }
    });
    return bad;
  };
  // tries the circle at several turns and keeps the clearest
  let best = [Infinity, 0];
  const TURNS = 24,
    most = Math.min(320, w / 2 - EDGE - 38); // steady from page to page
  const cost = (from) => {
    const R = circle(S, w, h, from, most),
      far = order.reduce((q, b, i) => q + 1 - Math.cos(ang(b) - (from + (i / S.length) * 2 * Math.PI)), 0);
    return [settle(R) + far * 30 + (320 - R) * 4, R];
  };
  for (let i = 0; i < TURNS; i++) {
    const from = S.length === 1 ? ang(order[0]) : (i / TURNS) * 2 * Math.PI,
      c = cost(from)[0];
    if (c < best[0]) best = [c, from];
  }
  const R = S.length ? cost(best[1])[1] : 90,
    cx = w / 2,
    cy = R + dot + 3 * LINE + 4 + EDGE; // the same height on every page
  shift([...S, ...T], cx, cy);
  const lines = order
    .flatMap((b, i) =>
      b.topics
        .filter((k) => k in C)
        .map(
          (k) =>
            `<path data-a="${esc(b.id)}" data-b="${esc(k)}" d="${curve(S[i], C[k], [cx, cy], 0.12)}" stroke="${colorOf(b)}"/>`,
        ),
    )
    .join('');
  return svg(
    w,
    2 * cy,
    `<circle class="ring" cx="${n1(cx)}" cy="${n1(cy)}" r="${n1(R)}"/><g class="lines">${lines}</g>${T.map((s) => node(s, t.color, '', 'topic')).join('')}${S.map((s, i) => node(s, colorOf(order[i]), '', 'book')).join('')}`,
    'Map of ' + t.name,
  );
}
export function select(root, key) {
  const s = root.querySelector('svg');
  if (!s) return;
  const near = new Set(key ? [key] : []);
  s.querySelectorAll('.lines path[data-b]').forEach((p) => {
    const on = !!key && (p.dataset.a === key || p.dataset.b === key);
    p.classList.toggle('on', on);
    if (on) {
      near.add(p.dataset.a);
      near.add(p.dataset.b);
    }
  });
  s.classList.toggle('sel', !!key);
  s.querySelectorAll('[data-n]').forEach((n) => n.classList.toggle('near', near.has(n.dataset.n)));
}
