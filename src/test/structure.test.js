import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile, access, mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import config from '../../config.js';
import { mainModuleURL } from '../../index.js';
import { runtimePaths, prepareDataDirectories } from '../core/main.js';

const projectRoot = fileURLToPath(new URL('../../', import.meta.url));

test('path runtime dan media menuju src serta nama bot tetap konsisten', async () => {
  assert.equal(runtimePaths.root, projectRoot);
  for (const [key, relative] of Object.entries({
    plugins: 'src/plugins', data: 'src/data', sessions: 'src/data/sessions', tmp: 'src/data/tmp', database: 'src/data/database.json',
  })) assert.equal(runtimePaths[key], path.join(projectRoot, relative));
  assert.equal(path.relative(projectRoot, path.resolve(projectRoot, config.menuThumbnail)), 'src/assets/media/ryo.jpg');
  assert.equal(path.relative(projectRoot, path.resolve(projectRoot, config.menuAudio)), 'src/assets/media/tes.mp3');
  for (const name of [config.name, config.menuFooter, config.menu.title]) assert.equal(name, 'HATSUNE MIKU MD');
  const manifest = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
  assert.equal(manifest.name, 'hatsune-miku-md');
});

test('semua import relatif dan target fork launcher tersedia setelah git mv', async () => {
  assert.equal(fileURLToPath(mainModuleURL), path.join(projectRoot, 'src/core/main.js'));
  await access(mainModuleURL);
  async function collect(directory) {
    const result = [];
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const filename = path.join(directory, entry.name);
      if (filename === runtimePaths.data) continue;
      if (entry.isDirectory()) result.push(...await collect(filename));
      else if (entry.name.endsWith('.js')) result.push(filename);
    }
    return result;
  }
  const files = [path.join(projectRoot, 'index.js'), path.join(projectRoot, 'config.js'), ...await collect(path.join(projectRoot, 'src'))];
  for (const filename of files) {
    const source = await readFile(filename, 'utf8');
    for (const match of source.matchAll(/\bfrom\s+['"]((?:\.\.\/|\.\/)[^'"]+)['"]/g)) {
      await access(new URL(match[1], pathToFileURL(filename)));
    }
  }
});

test('root tidak berisi source lama dan data di-ignore tanpa meng-ignore referensi', async () => {
  const entries = await readdir(projectRoot, { withFileTypes: true });
  assert.deepEqual(entries.filter((entry) => entry.isFile() && entry.name.endsWith('.js')).map((entry) => entry.name).sort(), ['config.js', 'index.js']);
  for (const name of ['main.js', 'handler.js', 'lib', 'plugins', 'media', 'sessions', 'tmp', 'database.json', 'ref']) {
    assert.equal(entries.some((entry) => entry.name === name), false, name);
  }
  const ignore = await readFile(path.join(projectRoot, '.gitignore'), 'utf8');
  assert.match(ignore, /^\/src\/data\/$/m);
  assert.doesNotMatch(ignore, /^\/?ref\/?$/m);
});

test('migrasi data legacy menjaga database, sesi, dan tmp serta aman dijalankan ulang', async (context) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'hatsune-miku-migrate-'));
  context.after(() => rm(directory, { recursive: true, force: true }));
  await mkdir(path.join(directory, 'sessions'));
  await mkdir(path.join(directory, 'tmp'));
  const database = JSON.stringify({ settings: { bot: { menuStyle: 3 } } });
  await writeFile(path.join(directory, 'database.json'), database);
  await writeFile(path.join(directory, 'sessions/creds.json'), '{"uji":true}');
  await writeFile(path.join(directory, 'tmp/cache'), 'cache-uji');
  const paths = await prepareDataDirectories(directory);
  assert.equal(await readFile(paths.database, 'utf8'), database);
  assert.equal(await readFile(path.join(paths.sessions, 'creds.json'), 'utf8'), '{"uji":true}');
  assert.equal(await readFile(path.join(paths.tmp, 'cache'), 'utf8'), 'cache-uji');
  await assert.rejects(access(path.join(directory, 'database.json')), { code: 'ENOENT' });
  await assert.rejects(access(path.join(directory, 'sessions')), { code: 'ENOENT' });
  await prepareDataDirectories(directory);
  assert.equal(await readFile(paths.database, 'utf8'), database);
});

test('konflik migrasi dihentikan sebelum data lama dipindahkan atau tertimpa', async (context) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'hatsune-miku-conflict-'));
  context.after(() => rm(directory, { recursive: true, force: true }));
  await mkdir(path.join(directory, 'src/data/sessions'), { recursive: true });
  await mkdir(path.join(directory, 'sessions'));
  await writeFile(path.join(directory, 'database.json'), '{"data":"lama"}');
  await writeFile(path.join(directory, 'sessions/creds.json'), '{"sesi":"lama"}');
  await writeFile(path.join(directory, 'src/data/sessions/creds.json'), '{"sesi":"baru"}');
  await assert.rejects(prepareDataDirectories(directory), /sama-sama ada/);
  assert.equal(await readFile(path.join(directory, 'database.json'), 'utf8'), '{"data":"lama"}');
  assert.equal(await readFile(path.join(directory, 'sessions/creds.json'), 'utf8'), '{"sesi":"lama"}');
  assert.equal(await readFile(path.join(directory, 'src/data/sessions/creds.json'), 'utf8'), '{"sesi":"baru"}');
  await assert.rejects(access(path.join(directory, 'src/data/database.json')), { code: 'ENOENT' });
});
