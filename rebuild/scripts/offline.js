import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const files = [
  'index.html',
  'theme.js',
  'manifest.webmanifest',
  'mark.svg',
  ...['assets', 'icons'].flatMap((dir) => readdirSync('dist/' + dir).map((name) => dir + '/' + name)),
];
const hash = createHash('sha256');
for (const path of files) hash.update(readFileSync('dist/' + path));
const source = readFileSync('scripts/worker.js', 'utf8');
writeFileSync(
  'dist/sw.js',
  'const CACHE = "electric-' +
    hash.update(source).digest('hex').slice(0, 16) +
    '", FILES = ' +
    JSON.stringify(files) +
    ';\n' +
    source,
);
