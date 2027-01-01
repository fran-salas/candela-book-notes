// Search ignores capitals and accents. fold keeps one output character per input character, so matches can be highlighted.
export const fold = (s) =>
  [...String(s ?? '')].map((c) => (c.normalize('NFD')[0] || c).toLowerCase()[0]).join('');
export const has = (text, words) => {
  const f = fold(text);
  return words.every((w) => f.includes(w));
};
const esc = (s) => s.replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
export function marked(text, words) {
  let ch = [...text],
    f = fold(text),
    on = new Array(ch.length).fill(false);
  for (const w of words)
    for (let i = f.indexOf(w); i >= 0; i = f.indexOf(w, i + 1))
      for (let j = i; j < i + w.length; j++) on[j] = true;
  const first = on.indexOf(true),
    from = first > 90 ? first - 50 : 0,
    to = Math.min(ch.length, from + 260);
  let out = from ? '…' : '';
  for (let i = from; i < to;) {
    let j = i;
    while (j < to && on[j] === on[i]) j++;
    const t = esc(ch.slice(i, j).join(''));
    out += on[i] ? `<mark>${t}</mark>` : t;
    i = j;
  }
  return out + (to < ch.length ? '…' : '');
}
