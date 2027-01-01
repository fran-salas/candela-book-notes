// Builds the installable app into dist/.
import { build } from 'esbuild';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
// leave out Mermaid import and unused languages: smaller download, fewer files
const slim = {
  name: 'slim',
  setup(b) {
    b.onResolve({ filter: /mermaid-to-excalidraw/ }, () => ({ path: 'x', namespace: 'none' }));
    b.onLoad({ filter: /.*/, namespace: 'none' }, () => ({
      contents:
        'export const parseMermaidToExcalidraw=async()=>{throw new Error("Not included")};export default {}',
    }));
    b.onLoad({ filter: /excalidraw[\/]dist[\/]prod[\/]chunk-[\w-]+\.js$/ }, (a) => {
      const s = fs.readFileSync(a.path, 'utf8');
      return s.includes('VITE_APP_FIREBASE_CONFIG')
        ? { contents: s.replace(/AIza[\w-]{35}/g, ''), loader: 'js' }
        : null;
    });
    b.onResolve({ filter: /locales\/[\w-]+(\.js)?$/ }, (a) =>
      /locales\/(en-|es-|percentages)/.test(a.path) ? null : { path: 'l', namespace: 'none' },
    );
    b.onLoad({ filter: /prod\/locales\/[\w-]+\.js$/ }, (a) =>
      /locales\/(en-|es-|percentages)/.test(a.path) ? null : { contents: 'export default {}' },
    );
  },
};
const X = 'node_modules/@excalidraw/excalidraw/dist/prod';
const pkg = JSON.parse(fs.readFileSync('package.json'));
const out = 'dist';
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);
const h = crypto.createHash('sha1');
for (const f of fs.readdirSync('src')) h.update(fs.readFileSync('src/' + f));
h.update(fs.readFileSync('scripts/build.mjs'));
const version = pkg.version.replace(/\.0$/, '') + '-' + h.digest('hex').slice(0, 6);
await build({
  entryPoints: { app: 'src/app.js' },
  bundle: true,
  splitting: true,
  format: 'esm',
  outdir: out,
  minify: true,
  target: ['es2022', 'safari16'],
  conditions: ['production'],
  jsx: 'automatic',
  chunkNames: 'c/[name]-[hash]',
  assetNames: 'fonts/[name]-[hash]',
  loader: { '.woff2': 'file' },
  legalComments: 'none',
  define: {
    'process.env.NODE_ENV': '"production"',
    'process.env.IS_PREACT': '"false"',
    __VERSION__: JSON.stringify(version),
  },
  banner: { js: 'self.EXCALIDRAW_ASSET_PATH??=new URL("./",document.baseURI).href;' },
  logLevel: 'warning',
  plugins: [slim],
});
// stylesheet of the drawing tool, loaded only when needed
const css = [];
for (const d of [out, out + '/c'])
  for (const f of fs.readdirSync(d))
    if (f.endsWith('.css')) {
      css.push(path.join(d, f));
    }
fs.writeFileSync(
  out + '/draw.css',
  css
    .map((f) => {
      const t = fs.readFileSync(f, 'utf8').replaceAll('../fonts/', './fonts/');
      fs.rmSync(f);
      return t;
    })
    .join('\n'),
);
for (const f of fs.readdirSync(X + '/fonts'))
  if (f !== 'Xiaolai') fs.cpSync(`${X}/fonts/${f}`, `${out}/fonts/${f}`, { recursive: true });
fs.copyFileSync('src/style.css', out + '/style.css');
// the sample library behind ?demo
for (const f of ['demo.js', 'demo-library.json']) fs.copyFileSync('src/' + f, out + '/' + f);
let html = fs.readFileSync('src/index.html', 'utf8');
html = html.replace(
  '<!--PWA-->',
  '<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon-192.png"><link rel="apple-touch-icon" href="icon-180.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Candela"><meta name="apple-mobile-web-app-status-bar-style" content="default"><meta name="theme-color" content="#f2f2f7" media="(prefers-color-scheme:light)"><meta name="theme-color" content="#000000" media="(prefers-color-scheme:dark)">',
);
// the address of this copy, for search engines and shared links
html = html.replace(
  '<!--SITE-->',
  `<link rel="canonical" href="${pkg.homepage}"><meta property="og:url" content="${pkg.homepage}"><meta property="og:image" content="${pkg.homepage}docs/images/hero.png">`,
);
fs.writeFileSync(
  out + '/manifest.webmanifest',
  JSON.stringify({
    id: './',
    name: 'Candela',
    description: pkg.description,
    short_name: 'Candela',
    start_url: './',
    scope: './',
    display: 'standalone',
    background_color: '#f2f2f7',
    theme_color: '#f2f2f7',
    icons: [192, 512].flatMap((s) =>
      ['any', 'maskable'].map((purpose) => ({
        src: `icon-${s}.png`,
        sizes: `${s}x${s}`,
        type: 'image/png',
        purpose,
      })),
    ),
  }),
);
for (const s of [180, 192, 512])
  if (fs.existsSync(`icons/icon-${s}.png`)) fs.copyFileSync(`icons/icon-${s}.png`, `${out}/icon-${s}.png`);
fs.writeFileSync(out + '/.nojekyll', '');
fs.writeFileSync(out + '/index.html', html);
const files = [];
(function walk(d) {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    f.isDirectory() ? walk(p) : files.push(path.relative(out, p));
  }
})(out);
{
  const l = files.filter((f) => f !== '.nojekyll');
  fs.writeFileSync(
    out + '/sw.js',
    fs
      .readFileSync('src/sw.js', 'utf8')
      .replace('__VERSION__', version)
      .replace('__FILES__', JSON.stringify(l)),
  );
}
console.log(
  out,
  version,
  files.length,
  'files',
  (files.reduce((n, f) => n + fs.statSync(path.join(out, f)).size, 0) / 1e6).toFixed(1) + ' MB',
);
