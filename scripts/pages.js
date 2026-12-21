import { mkdir, copyFile } from 'node:fs/promises';

// GitHub Pages can serve this directory exactly as it is committed.
const docs = new URL('../docs/', import.meta.url);
await mkdir(docs, { recursive: true });
await copyFile(new URL('../dist/index.html', import.meta.url), new URL('index.html', docs));
console.log('Refreshed the static game in docs/index.html.');
