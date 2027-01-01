const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
export function wrap(s, n = 14, max = 2) {
  const out = [''];
  for (const w of s.split(/\s+/)) {
    const l = out.at(-1);
    if (!l || (l + ' ' + w).length <= n) out[out.length - 1] = l ? l + ' ' + w : w;
    else out.push(w);
  }
  if (out.length > max) {
    out.length = max;
    out[max - 1] = out[max - 1].slice(0, n - 1).replace(/[\s,.:]+$/, '') + '…';
  }
  return out.map((l) => (l.length > n + 4 ? l.slice(0, n + 3) + '…' : l));
}
const pt = (cx, cy, rx, ry, a) => [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
const label = (x, y, lines, cls = '') =>
  `<text class="${cls}" x="${x.toFixed(1)}" y="${y.toFixed(1)}">${lines.map((l, i) => `<tspan x="${x.toFixed(1)}" dy="${i ? 14 : 0}">${esc(l)}</tspan>`).join('')}</text>`;
const node = (key, name, x, y, r, color, inner, lines, cls) =>
  `<g data-n="${esc(key)}" class="${cls}" tabindex="0" role="button" aria-label="${esc(name)}"><circle class="hit" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${Math.max(r + 4, 24)}"/><circle class="dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${color}"/>${inner ? `<text class="num" x="${x.toFixed(1)}" y="${(y + 5).toFixed(1)}">${inner}</text>` : ''}${label(x, y + r + 14, lines)}</g>`;
const curve = (a, b, c, k) =>
  `M${a.map((n) => n.toFixed(1))}Q${(((a[0] + b[0]) / 2) * (1 - k) + c[0] * k).toFixed(1)} ${(((a[1] + b[1]) / 2) * (1 - k) + c[1] * k).toFixed(1)} ${b.map((n) => n.toFixed(1))}`;
const svg = (w, h, body, title) =>
  `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="group" aria-label="${esc(title)}">${body}</svg>`;

export function home(w, h, themes, books, themesOf) {
  const cx = w / 2,
    cy = h / 2 - 8,
    rx = Math.min(w / 2 - 52, 300),
    ry = h / 2 - 62,
    P = {};
  themes.forEach((t, i) => {
    P[t.id] = pt(cx, cy, rx, ry, -Math.PI / 2 + (i / themes.length) * 2 * Math.PI);
  });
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
  const lines = Object.entries(pair)
    .map(([k, c]) => {
      const [a, b] = k.split('|');
      return P[a] && P[b]
        ? `<path d="${curve(P[a], P[b], [cx, cy], 0.45)}" stroke="url(#g-${a}-${b})" style="stroke-width:${Math.min(c * 2, 10)}px"/>`
        : '';
    })
    .join('');
  const col = (id) => themes.find((t) => t.id === id)?.color;
  const defs = Object.keys(pair)
    .map((k) => {
      const [a, b] = k.split('|');
      return P[a] && P[b]
        ? `<linearGradient id="g-${a}-${b}" gradientUnits="userSpaceOnUse" x1="${P[a][0]}" y1="${P[a][1]}" x2="${P[b][0]}" y2="${P[b][1]}"><stop stop-color="${col(a)}"/><stop offset="1" stop-color="${col(b)}"/></linearGradient>`
        : '';
    })
    .join('');
  return svg(
    w,
    h,
    `<defs>${defs}</defs><ellipse class="ring" cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/><g class="lines soft">${lines}</g>${label(cx, cy, [books.length + (books.length === 1 ? ' book' : ' books')], 'mid')}${themes.map((t) => node(t.id, `${t.name}, ${n[t.id] || 0} books`, ...P[t.id], Math.min(19 + Math.sqrt(n[t.id] || 0) * 5, 38), t.color, String(n[t.id] || 0), wrap(t.name, 16), 'theme')).join('')}`,
    'Map of themes',
  );
}
export function theme(w, h, t, topics, books, colorOf) {
  const cx = w / 2,
    cy = h / 2 - 8,
    rx = Math.min(w / 2 - 44, 320),
    ry = h / 2 - 58,
    TA = {},
    P = {},
    many = topics.length > 6;
  topics.forEach((k, i) => {
    TA[k.id] = (many ? 0 : -Math.PI / 2) + ((i + 0.5) / topics.length) * 2 * Math.PI;
    const q = many ? (i % 2 ? 0.66 : 0.4) : 0.5;
    P[k.id] = pt(cx, cy, rx * q, ry * q, TA[k.id]);
  });
  // books sit near their topics, which keeps the lines short
  const ang = (b) => {
    let x = 0,
      y = 0;
    for (const k of b.topics)
      if (k in TA) {
        x += Math.cos(TA[k]);
        y += Math.sin(TA[k]);
      }
    const a = Math.atan2(y, x) + Math.PI / 2;
    return (a + 2 * Math.PI) % (2 * Math.PI);
  };
  const S = books
      .map((b) => [ang(b), b])
      .sort((a, b) => a[0] - b[0])
      .map((x) => x[1]),
    N = S.length;
  let best = 0,
    bs = Infinity;
  for (let s = 0; s < 24; s++) {
    const o = ((s / 24) * 2 * Math.PI) / Math.max(N, 1);
    const d = S.reduce((q, b, i) => q + 1 - Math.cos(ang(b) - (o + (i / N) * 2 * Math.PI)), 0);
    if (d < bs) {
      bs = d;
      best = o;
    }
  }
  if (N === 1) best = ang(S[0]);
  S.forEach((b, i) => {
    P[b.id] = pt(cx, cy, rx, ry, -Math.PI / 2 + best + (i / N) * 2 * Math.PI);
  });
  const lines = S.flatMap((b) =>
    b.topics
      .filter((k) => k in TA)
      .map(
        (k) =>
          `<path data-a="${esc(b.id)}" data-b="${esc(k)}" d="${curve(P[b.id], P[k], [cx, cy], 0.12)}" stroke="${colorOf(b)}"/>`,
      ),
  ).join('');
  const spokes = topics
    .map(
      (k) =>
        `<path data-b="${esc(k.id)}" data-a="" class="spoke" d="M${cx} ${cy}L${P[k.id].map((n) => n.toFixed(1))}" stroke="${t.color}"/>`,
    )
    .join('');
  return svg(
    w,
    h,
    `<ellipse class="ring" cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/><ellipse class="ring" cx="${cx}" cy="${cy}" rx="${rx * (many ? 0.57 : 0.5)}" ry="${ry * (many ? 0.57 : 0.5)}"/><g class="lines">${spokes}${lines}</g>${many ? '' : label(cx, cy - (wrap(t.name, 12).length - 1) * 7 + 4, wrap(t.name, 12), 'mid')}${topics.map((k) => node(k.id, 'Topic ' + k.name, ...P[k.id], 9, t.color, '', wrap(k.name, 13), 'topic')).join('')}${S.map((b) => node(b.id, b.title, ...P[b.id], 14, colorOf(b), '', wrap(b.title, 13, 3), 'book')).join('')}`,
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
