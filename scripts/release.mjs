// Copies dist/ to the repository root, which is what GitHub Pages serves.
// Old generated chunks are removed first, so nothing stale is left behind.
import fs from 'fs';

for (const dir of ['c', 'fonts']) fs.rmSync(dir, { recursive: true, force: true });
fs.cpSync('dist', '.', { recursive: true });
console.log('Site files updated. Commit and push to publish.');
