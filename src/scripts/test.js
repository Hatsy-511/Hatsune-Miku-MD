import { readdir } from 'node:fs/promises';

// Tanpa child runner agar pengujian juga berjalan pada sandbox yang membatasi fork test.
const directory = new URL('../test/', import.meta.url);
for (const file of (await readdir(directory)).filter((name) => name.endsWith('.test.js')).sort()) {
  await import(new URL(file, directory));
}
