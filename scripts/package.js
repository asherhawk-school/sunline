import { build } from 'vite';
import { chmod, copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';

const release = new URL('../release/', import.meta.url);
await mkdir(release, { recursive: true });
const result = await build({
  configFile: false,
  logLevel: 'warn',
  ssr: { noExternal: ['ws'] },
  build: {
    write: false,
    ssr: 'scripts/host-entry.js',
    minify: true,
    rollupOptions: { output: { format: 'es' } },
  },
});
if (result.output.length !== 1 || !result.output[0].code)
  throw new Error('Expected a single server bundle');
const wsNotice = await readFile(new URL('../node_modules/ws/LICENSE', import.meta.url), 'utf8');
const start = [
  '#!/bin/zsh',
  '# Sunline LAN host. Run on a trusted private network.',
  '# This launcher includes the game, its server and the ws runtime.',
  'set -eu',
  'export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"',
  'if ! command -v node >/dev/null; then',
  '  echo "Install Node.js 22.12 or later, then reopen this launcher."',
  '  exit 1',
  'fi',
  'export HOST="${HOST:-0.0.0.0}"',
  'echo "Starting Sunline. Close this Terminal window to stop sharing the game."',
  "exec node --input-type=module <<'SUNLINE_HOST'",
  '/* ' + wsNotice + ' */',
  result.output[0].code,
  'SUNLINE_HOST',
  '',
].join('\n');
const file = new URL('Host Multiplayer.command', release);
await writeFile(file, start);
await chmod(file, 0o755);
await copyFile(new URL('../dist/index.html', import.meta.url), new URL('Play Sunline.html', release));
console.log('Wrote the standalone game and the macOS multiplayer launcher to release/.');
