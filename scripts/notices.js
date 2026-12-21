import { readFile, writeFile } from 'node:fs/promises';
const packages = [
  'three',
  'ws',
  '@fontsource-variable/manrope',
  '@fontsource/barlow-condensed',
  '@fontsource/racing-sans-one',
];
const sections = await Promise.all(
  packages.map(async (name) => {
    const base = new URL('../node_modules/' + name + '/', import.meta.url);
    const meta = JSON.parse(await readFile(new URL('package.json', base), 'utf8'));
    const license = (await readFile(new URL('LICENSE', base), 'utf8')).trim();
    return '## ' + name + ' ' + meta.version + '\n\n' + license + '\n';
  })
);
const all = '# Third-party notices\n\n' + sections.join('\n');
const target = new URL('../dist/index.html', import.meta.url);
const html = await readFile(target, 'utf8');
if (!html.includes('<!-- Sunline notices')) {
  await writeFile(target, html + '\n<!-- Sunline notices\n' + all.replaceAll('-->', '—>') + '\n-->\n');
}
await writeFile(new URL('../THIRD_PARTY_NOTICES.md', import.meta.url), all);
