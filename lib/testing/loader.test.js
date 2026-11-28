import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { PluginLoader } from '../../main.js';
import { collectCategories } from '../../plugins/main/menu.js';

const logger = { info() {}, error() {} };
const source = (tag, marker = '') => `const handler = async () => '${marker}'; handler.tags = ['${tag}']; handler.help = ['uji']; handler.command = /^uji$/; export default handler;`;

async function temporary(context) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'hatsune-miku-loader-'));
  context.after(() => rm(directory, { recursive: true, force: true }));
  await writeFile(path.join(directory, 'package.json'), '{"type":"module"}');
  return directory;
}

test('loader rekursif mengisolasi sintaks/import rusak dan membuang revisi lama', async (context) => {
  const directory = await temporary(context);
  await mkdir(path.join(directory, 'nested'));
  const valid = path.join(directory, 'nested/valid.js');
  await writeFile(valid, source('kategori-asli'));
  await writeFile(path.join(directory, 'broken.js'), 'export default {');
  await writeFile(path.join(directory, 'throws.js'), 'throw new Error("import gagal");');
  const loader = new PluginLoader(directory, { logger });
  await loader.reload();
  assert.equal(loader.plugins.size, 1);
  assert.ok(collectCategories(loader.plugins).has('kategori-asli'));
  assert.equal(collectCategories(loader.plugins).has('nested'), false);
  await writeFile(valid, source('kategori-baru', 'versi dua'));
  await loader.reload();
  assert.ok(collectCategories(loader.plugins).has('kategori-baru'));
  assert.equal(collectCategories(loader.plugins).has('kategori-asli'), false);
  await writeFile(valid, 'export default (');
  await loader.reload();
  assert.equal(loader.plugins.size, 0);
  await writeFile(valid, source('pulih'));
  await loader.reload();
  assert.ok(collectCategories(loader.plugins).has('pulih'));
  await rm(valid);
  await loader.reload();
  assert.equal(loader.plugins.size, 0);
  await loader.close();
});

test('polling mendeteksi folder/file baru, perubahan, dan hapus tanpa restart', async (context) => {
  const directory = await temporary(context);
  const loader = new PluginLoader(directory, { logger, interval: 30 });
  context.after(() => loader.close());
  await loader.start();
  async function until(condition) {
    const timeout = Date.now() + 5000;
    while (!condition() && Date.now() < timeout) await delay(30);
    assert.ok(condition(), 'perubahan plugin harus terdeteksi');
  }
  await mkdir(path.join(directory, 'baru'));
  const file = path.join(directory, 'baru/uji.js');
  await writeFile(file, source('otomatis'));
  await until(() => collectCategories(loader.plugins).has('otomatis'));
  await writeFile(file, source('berganti', 'update'));
  await until(() => collectCategories(loader.plugins).has('berganti'));
  await rm(file);
  await until(() => loader.plugins.size === 0);
});
