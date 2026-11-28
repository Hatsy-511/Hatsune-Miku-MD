import { readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const files = ['index.js', 'main.js', 'handler.js', 'config.js'];
async function collect(directory) {
  for (const entry of await readdir(path.join(root, directory), { withFileTypes: true })) {
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) await collect(filename);
    else if (entry.name.endsWith('.js')) files.push(filename);
  }
}
for (const directory of ['lib', 'plugins', 'scripts', 'test']) await collect(directory);
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', path.join(root, file)], { stdio: 'inherit' });
  if (result.status !== 0 || result.error) process.exit(1);
}
console.log(`${files.length} file JavaScript lolos pemeriksaan sintaks.`);
