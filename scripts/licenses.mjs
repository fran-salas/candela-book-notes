// Collects the licence of every package that ends up in the app.
import { build } from 'esbuild';
import fs from 'fs';
import path from 'path';

const result = await build({
  entryPoints: ['src/app.js'],
  bundle: true,
  splitting: true,
  format: 'esm',
  outdir: '/tmp/candela-licenses',
  write: false,
  metafile: true,
  conditions: ['production'],
  jsx: 'automatic',
  define: { __VERSION__: '""', 'process.env.NODE_ENV': '"production"', 'process.env.IS_PREACT': '"false"' },
  loader: { '.woff2': 'file' },
  logLevel: 'error',
});
const packages = new Map();
for (const file of Object.keys(result.metafile.inputs)) {
  const at = file.lastIndexOf('node_modules/');
  if (at < 0) continue;
  const rest = file.slice(at + 13).split('/');
  const dir = file.slice(0, at + 13) + (rest[0].startsWith('@') ? rest.slice(0, 2).join('/') : rest[0]);
  const info = JSON.parse(fs.readFileSync(path.join(dir, 'package.json')));
  const text = fs.readdirSync(dir).find((f) => /^(licen[cs]e|copying)/i.test(f));
  packages.set(`${info.name} ${info.version}`, {
    license: info.license?.type || info.license || 'see its repository',
    text: text
      ? fs.readFileSync(path.join(dir, text), 'utf8').trim()
      : `Licence text: ${(info.repository?.url || info.repository || info.homepage || `https://www.npmjs.com/package/${info.name}`).replace(/^git\+/, '')}`,
  });
}
const line = '\n' + '-'.repeat(78) + '\n';
let out = 'Candela includes these open-source packages. Each keeps its own licence.\n';
for (const [name, p] of [...packages].sort()) out += `${line}${name} (${p.license})\n\n${p.text}\n`;
fs.writeFileSync('THIRD_PARTY_LICENSES.txt', out);
console.log(packages.size, 'packages');
