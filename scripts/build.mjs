import { cp, mkdir, readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'src');
const dataDir = path.join(root, 'source-data');
const distDir = path.join(root, 'dist');

await rm(distDir, { recursive: true, force: true });
await mkdir(path.join(distDir, 'data'), { recursive: true });

for (const name of await readdir(srcDir)) {
  await cp(path.join(srcDir, name), path.join(distDir, name), { recursive: true });
}

const dataFiles = ['models.json', 'endpoints.json', 'mcp-tools.json', 'meta.json'];
for (const name of dataFiles) {
  await cp(path.join(dataDir, name), path.join(distDir, 'data', name));
}

let total = 0;
for (const name of await readdir(distDir)) {
  const s = await stat(path.join(distDir, name));
  total += s.isDirectory() ? 0 : s.size;
}
console.log(`Built dist/ with ${dataFiles.length} data files (${(total / 1024).toFixed(0)} KB top-level assets).`);
