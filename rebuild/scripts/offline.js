import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

// Firebase (src/cloud.js) is left out: only people who sign in download it.
const files = [
  'index.html',
  'theme.js',
  'manifest.webmanifest',
  'mark.svg',
  ...['assets', 'icons'].flatMap((dir) => readdirSync('dist/' + dir)
      .filter((name) => !name.startsWith('cloud-'))
      .map((name) => dir + '/' + name),
  ),
];
const hash = createHash('sha256');
for (const path of files) hash.update(readFileSync('dist/' + path));
const source = readFileSync('scripts/worker.js', 'utf8');
writeFileSync(
  'dist/sw.js',
  'const CACHE = "electric-' +
    hash.update(source).digest('hex').slice(0, 16) +
    '", FILES = ' +
    // Hosts may redirect /index.html to /, and browsers refuse to open a page saved from a redirect.
    JSON.stringify(files.map((path) => (path === 'index.html' ? '/' : path))) +
    ';\n' +
    source,
);
