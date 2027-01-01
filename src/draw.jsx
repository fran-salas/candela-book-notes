import React from 'react';
import { createRoot } from 'react-dom/client';
import {
  Excalidraw,
  exportToSvg,
  convertToExcalidrawElements,
  restoreElements,
  newElementWith,
} from '@excalidraw/excalidraw';
import '@excalidraw/excalidraw/index.css';
// A new template is measured again once the handwriting font has loaded, or its words get cut off.
async function remeasure(api) {
  const words = api
    .getSceneElements()
    .map((e) => e.text || '')
    .join(' ');
  for (let i = 0; i < 40 && ![...document.fonts].some((f) => /Excalifont/.test(f.family)); i++)
    await new Promise((r) => setTimeout(r, 100));
  await document.fonts.load('20px Excalifont', words).catch(() => {});
  // wrap again from the original words, not from lines broken for another font
  const fresh = api.getSceneElements().map((e) => (e.containerId ? { ...e, text: e.originalText } : e));
  const all = restoreElements(fresh, null, { refreshDimensions: true, repairBindings: true });
  const labels = new Map(all.filter((e) => e.containerId).map((e) => [e.containerId, e]));
  const PAD = 24;
  const taller = new Map(); // box id -> new position and height, when its words need more room
  for (const box of all) {
    const label = labels.get(box.id);
    if (label && box.type === 'rectangle' && label.height + PAD > box.height) {
      const height = label.height + PAD;
      taller.set(box.id, { height, y: box.y - (height - box.height) / 2 });
    }
  }
  api.updateScene({
    elements: all.map((e) => {
      if (taller.has(e.id)) return newElementWith(e, taller.get(e.id));
      const box = e.containerId && all.find((x) => x.id === e.containerId);
      if (box) return newElementWith(e, { y: box.y + (box.height - e.height) / 2 }, true);
      return e.type === 'text' ? newElementWith(e, {}, true) : e;
    }),
  });
}
export function openEditor(host, { rec, dark, fresh, onSave }) {
  const root = createRoot(host);
  let t = 0,
    latest = null;
  const flush = () => {
    clearTimeout(t);
    if (!latest) return Promise.resolve();
    const l = latest;
    latest = null;
    return onSave(l);
  };
  let sig = sum(rec?.elements || []);
  root.render(
    <Excalidraw
      excalidrawAPI={(api) =>
        setTimeout(async () => {
          if (fresh) await remeasure(api);
          if (rec?.elements?.length)
            api.scrollToContent(undefined, { fitToViewport: true, viewportZoomFactor: 0.9 });
        }, 250)
      }
      initialData={{
        elements: rec?.elements || [],
        files: rec?.files || {},
        scrollToContent: true,
        appState: { currentItemFontFamily: 5 },
      }}
      theme={dark ? 'dark' : 'light'}
      UIOptions={{
        canvasActions: { loadScene: false, saveToActiveFile: false, export: false, toggleTheme: false },
      }}
      onChange={(els, app, files) => {
        const s = sum(els);
        if (s === sig) return;
        sig = s;
        const used = {};
        for (const e of els) if (e.fileId && files[e.fileId]) used[e.fileId] = files[e.fileId];
        latest = { elements: els.map((e) => ({ ...e })), files: used };
        clearTimeout(t);
        t = setTimeout(flush, 700);
      }}
    />,
  );
  return {
    flush,
    close: async () => {
      await flush();
      root.unmount();
    },
  };
}
const sum = (els) =>
  els.length + ':' + els.reduce((n, e) => (n + e.version * 7 + ((e.versionNonce || 0) % 99991)) % 1e12, 0);
export const live = (rec) => (rec?.elements || []).filter((e) => !e.isDeleted);
export const text = (rec) =>
  live(rec)
    .filter((e) => e.type === 'text')
    .map((e) => e.originalText || e.text)
    .join(' · ');
export async function preview(rec, dark) {
  const svg = await exportToSvg({
    elements: live(rec),
    files: rec.files || {},
    appState: { exportBackground: false, exportWithDarkMode: dark },
    exportPadding: 16,
  });
  svg.removeAttribute('width');
  svg.removeAttribute('height');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Your mind map');
  return svg;
}
const COL = ['#ffec99', '#b2f2bb', '#a5d8ff', '#ffc9c9', '#d0bfff', '#ffd8a8'];
const box = (id, x, y, w, h, text, bg) => ({
  type: 'rectangle',
  id,
  x,
  y,
  width: w,
  height: h,
  roundness: { type: 3 },
  backgroundColor: bg,
  fillStyle: 'solid',
  label: { text, fontSize: 18 },
});
const arrow = (x, y, dx, dy) => ({
  type: 'arrow',
  x,
  y,
  points: [
    [0, 0],
    [dx, dy],
  ],
  strokeWidth: 2,
  strokeColor: '#868e96',
});
const head = (t) => ({ type: 'text', x: 0, y: -70, text: t, fontSize: 28 });
export const TEMPLATES = {
  summary: [
    'One-page summary',
    (t) => [
      head(t),
      box('a', 0, 0, 640, 110, 'Big idea, in one sentence', COL[0]),
      box('b', 0, 130, 200, 170, 'Key idea 1', COL[2]),
      box('c', 220, 130, 200, 170, 'Key idea 2', COL[2]),
      box('d', 440, 130, 200, 170, 'Key idea 3', COL[2]),
      box('e', 0, 320, 310, 140, 'What surprised me', COL[4]),
      box('f', 330, 320, 310, 140, 'What I will do', COL[1]),
    ],
  ],
  map: [
    'Mind map',
    (t) => [
      {
        type: 'ellipse',
        x: -130,
        y: -60,
        width: 260,
        height: 120,
        backgroundColor: COL[0],
        fillStyle: 'solid',
        label: { text: t, fontSize: 22 },
      },
      ...[
        [-460, -200],
        [240, -200],
        [-460, 130],
        [240, 130],
      ].map(([x, y], i) => box('m' + i, x, y, 220, 80, 'Idea ' + (i + 1), COL[i + 1])),
      arrow(-110, -45, -135, -95),
      arrow(110, -45, 135, -95),
      arrow(-110, 45, -135, 95),
      arrow(110, 45, 135, 95),
    ],
  ],
  argument: [
    'Argument map',
    (t) => [
      head(t),
      box('a', 150, 0, 340, 100, 'The claim', COL[0]),
      box('b', 0, 170, 200, 120, 'Reason', COL[1]),
      box('c', 220, 170, 200, 120, 'Evidence', COL[2]),
      box('d', 440, 170, 200, 120, 'Objection', COL[3]),
      box('e', 150, 360, 340, 100, 'Do I agree? Why?', COL[4]),
      arrow(100, 165, 120, -60),
      arrow(320, 165, 0, -60),
      arrow(540, 165, -120, -60),
    ],
  ],
};
export const template = (key, title) =>
  convertToExcalidrawElements(TEMPLATES[key][1](title), { regenerateIds: true });
export function fromNotes(title, branches) {
  const els = [
    {
      type: 'ellipse',
      id: 'c',
      x: -150,
      y: -70,
      width: 300,
      height: 140,
      backgroundColor: '#fff3bf',
      fillStyle: 'solid',
      strokeWidth: 2,
      label: { text: title, fontSize: 24 },
    },
  ];
  const b = branches.slice(0, 8),
    R = Math.ceil(b.length / 2);
  b.forEach((t, i) => {
    const right = i < R,
      n = right ? R : b.length - R,
      k = right ? i : i - R,
      y = (k - (n - 1) / 2) * 140,
      x = right ? 270 : -530;
    els.push({
      type: 'rectangle',
      id: 'b' + i,
      x,
      y: y - 45,
      width: 260,
      height: 90,
      roundness: { type: 3 },
      backgroundColor: COL[i % 6],
      fillStyle: 'solid',
      label: { text: t, fontSize: 18 },
    });
    const sx = right ? 146 : -146,
      ex = right ? x - 6 : x + 266,
      sy = Math.max(-30, Math.min(30, y / 6));
    els.push({
      type: 'line',
      id: 'l' + i,
      x: sx,
      y: sy,
      points: [
        [0, 0],
        [(ex - sx) / 2, (y - sy) * 0.75],
        [ex - sx, y - sy],
      ],
      roundness: { type: 2 },
      strokeWidth: 2,
      strokeColor: '#868e96',
    });
  });
  return convertToExcalidrawElements(els, { regenerateIds: true });
}
