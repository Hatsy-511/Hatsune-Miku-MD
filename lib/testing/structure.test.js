import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile, access, mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import config from '../../config.js';
import { mainModuleURL } from '../../index.js';
import { runtimePaths, prepareDataDirectories, PluginLoader } from '../../main.js';

const projectRoot = fileURLToPath(new URL('../../', import.meta.url));

test('path runtime sesuai layout root/lib/plugins/json dan nama bot konsisten', async () => {
  assert.equal(runtimePaths.root, projectRoot);
  for (const [key, relative] of Object.entries({
    plugins: 'plugins', data: 'json', sessions: 'sessions', tmp: 'tmp', database: 'json/database.json',
  })) assert.equal(runtimePaths[key], path.join(projectRoot, relative));
  assert.equal(path.relative(projectRoot, path.resolve(projectRoot, config.menuThumbnail)), 'media/ryo.jpg');
  assert.equal(path.relative(projectRoot, path.resolve(projectRoot, config.menuAudio)), 'media/tes.mp3');
  for (const name of [config.name, config.menuFooter, config.menu.title]) assert.equal(name, 'HATSUNE MIKU MD');
  const manifest = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
  assert.equal(manifest.name, 'hatsune-miku-md');
});

test('semua import relatif dan target fork launcher tersedia setelah git mv', async () => {
  assert.equal(fileURLToPath(mainModuleURL), path.join(projectRoot, 'main.js'));
  await access(mainModuleURL);
  async function collect(directory) {
    const result = [];
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const filename = path.join(directory, entry.name);
      if (entry.isDirectory()) result.push(...await collect(filename));
      else if (entry.name.endsWith('.js')) result.push(filename);
    }
    return result;
  }
  const files = ['index.js', 'main.js', 'handler.js', 'config.js'].map((filename) => path.join(projectRoot, filename));
  for (const directory of ['lib', 'plugins']) files.push(...await collect(path.join(projectRoot, directory)));
  assert.deepEqual(await collect(path.join(projectRoot, 'src')), [], 'src tidak boleh memuat kode JavaScript');
  for (const filename of files) {
    const source = await readFile(filename, 'utf8');
    for (const match of source.matchAll(/\bfrom\s+['"]((?:\.\.\/|\.\/)[^'"]+)['"]/g)) {
      await access(new URL(match[1], pathToFileURL(filename)));
    }
  }
});

test('root berisi entry/core, Docker, folder kategori, dan src hanya aset statis', async () => {
  const entries = await readdir(projectRoot, { withFileTypes: true });
  assert.deepEqual(entries.filter((entry) => entry.isFile() && entry.name.endsWith('.js')).map((entry) => entry.name).sort(), ['config.js', 'handler.js', 'index.js', 'main.js']);
  for (const name of ['Dockerfile', 'docker-compose.yml', '.dockerignore', 'lib', 'plugins', 'media', 'json', 'src']) {
    assert.equal(entries.some((entry) => entry.name === name), true, name);
  }
  for (const name of ['database.json', 'ref', 'scripts', 'test']) {
    assert.equal(entries.some((entry) => entry.name === name), false, name);
  }
  const ignore = await readFile(path.join(projectRoot, '.gitignore'), 'utf8');
  for (const rule of ['/sessions/', '/tmp/', '/json/database.json']) assert.ok(ignore.split('\n').includes(rule));
  assert.doesNotMatch(ignore, /^\/?ref\/?$/m);
  for (const directory of ['core', 'lib', 'plugins', 'scripts', 'test', 'data']) {
    await assert.rejects(access(path.join(projectRoot, 'src', directory)), { code: 'ENOENT' });
  }
});

test('migrasi data legacy menjaga database, sesi, dan tmp serta aman dijalankan ulang', async (context) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'hatsune-miku-migrate-'));
  context.after(() => rm(directory, { recursive: true, force: true }));
  await mkdir(path.join(directory, 'src/data/sessions'), { recursive: true });
  await mkdir(path.join(directory, 'src/data/tmp'));
  const database = JSON.stringify({ settings: { bot: { menuStyle: 3 } } });
  await writeFile(path.join(directory, 'src/data/database.json'), database);
  await writeFile(path.join(directory, 'src/data/sessions/creds.json'), '{"uji":true}');
  await writeFile(path.join(directory, 'src/data/tmp/cache'), 'cache-uji');
  const paths = await prepareDataDirectories(directory);
  assert.equal(await readFile(paths.database, 'utf8'), database);
  assert.equal(await readFile(path.join(paths.sessions, 'creds.json'), 'utf8'), '{"uji":true}');
  assert.equal(await readFile(path.join(paths.tmp, 'cache'), 'utf8'), 'cache-uji');
  await assert.rejects(access(path.join(directory, 'src/data')), { code: 'ENOENT' });
  await prepareDataDirectories(directory);
  assert.equal(await readFile(paths.database, 'utf8'), database);
});

test('konflik migrasi dihentikan sebelum data lama dipindahkan atau tertimpa', async (context) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'hatsune-miku-conflict-'));
  context.after(() => rm(directory, { recursive: true, force: true }));
  await mkdir(path.join(directory, 'src/data/sessions'), { recursive: true });
  await mkdir(path.join(directory, 'sessions'));
  await writeFile(path.join(directory, 'database.json'), '{"data":"lama"}');
  await writeFile(path.join(directory, 'src/data/sessions/creds.json'), '{"sesi":"lama"}');
  await writeFile(path.join(directory, 'sessions/creds.json'), '{"sesi":"baru"}');
  await assert.rejects(prepareDataDirectories(directory), /sama-sama ada/);
  assert.equal(await readFile(path.join(directory, 'database.json'), 'utf8'), '{"data":"lama"}');
  assert.equal(await readFile(path.join(directory, 'src/data/sessions/creds.json'), 'utf8'), '{"sesi":"lama"}');
  assert.equal(await readFile(path.join(directory, 'sessions/creds.json'), 'utf8'), '{"sesi":"baru"}');
  await assert.rejects(access(path.join(directory, 'json/database.json')), { code: 'ENOENT' });
});

test('dua sumber database lama ditolak tanpa menimpa salah satunya', async (context) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'hatsune-miku-double-db-'));
  context.after(() => rm(directory, { recursive: true, force: true }));
  await mkdir(path.join(directory, 'src/data'), { recursive: true });
  await writeFile(path.join(directory, 'database.json'), '{"asal":"root"}');
  await writeFile(path.join(directory, 'src/data/database.json'), '{"asal":"layout-lama"}');
  await assert.rejects(prepareDataDirectories(directory), /sama-sama ada/);
  assert.equal(await readFile(path.join(directory, 'database.json'), 'utf8'), '{"asal":"root"}');
  assert.equal(await readFile(path.join(directory, 'src/data/database.json'), 'utf8'), '{"asal":"layout-lama"}');
  await assert.rejects(access(path.join(directory, 'json/database.json')), { code: 'ENOENT' });
});

test('semua plugin bawaan berada di folder yang sesuai tags handler', async () => {
  const loader = new PluginLoader(runtimePaths.plugins, { logger: { info() {}, error() {} } });
  await loader.reload();
  assert.equal(loader.plugins.size, 5);
  for (const [filename, handler] of loader.plugins) {
    assert.ok(handler.tags.includes(filename.split('/')[0]), filename);
  }
  await loader.close();
});
