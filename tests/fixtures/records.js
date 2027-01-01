import seed from './books.js';
export default function () {
  return seed.map((b) => {
    const items = [
      ...b.notes.map((t, i) => ({ id: b.id + '-n' + i, k: 'note', text: t, ts: 100 + i })),
      ...b.ch.map(([h, t], i) => ({ id: b.id + '-c' + i, k: 'chapter', title: h, text: t, ts: 200 + i })),
    ];
    const r = { id: 'book-' + b.id, type: 'book', ts: {}, items };
    for (const k of [
      'title',
      'author',
      'status',
      'rating',
      'started',
      'finished',
      'pages',
      'topics',
      'big',
      'action',
    ]) {
      r[k] = b[k];
      r.ts[k] = 1;
    }
    r.ts.topics = 2;
    r.example = true;
    r.ts.example = 1;
    return r;
  });
}
