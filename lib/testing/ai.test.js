import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createAI } from '../ai.js';
import ai from '../../plugins/ai/ai.js';

function fixture(options = {}) {
  const workers = [];
  let stopped = 0;
  const ask = createAI({
    cooldownMs: 0,
    spawn() {
      const worker = new EventEmitter();
      worker.send = (payload, callback) => { worker.payload = payload; callback(); };
      workers.push(worker);
      return worker;
    },
    stop() { stopped++; },
    ...options,
  });
  return { ask, workers, get stopped() { return stopped; } };
}

test('AI menolak paralel dan melepas worker setelah jawaban', async () => {
  const f = fixture();
  const pending = f.ask(' Halo ');
  assert.deepEqual(f.workers[0].payload, { prompt: 'Halo' });
  await assert.rejects(f.ask('kedua'), /busy/);
  f.workers[0].emit('message', { text: 'Hai!' });
  assert.equal(await pending, 'Hai!');
  assert.equal(f.stopped, 1);
});

test('AI menghentikan worker timeout dan menerima permintaan berikutnya', async () => {
  const f = fixture({ timeoutMs: 10 });
  await assert.rejects(f.ask('halo'), /timeout/);
  assert.equal(f.stopped, 1);
  const next = f.ask('ulang');
  f.workers[1].emit('message', { text: 'Sukses' });
  assert.equal(await next, 'Sukses');
});

test('AI menangani input salah, jawaban kosong, dependensi hilang, dan proses mati', async () => {
  const f = fixture();
  await assert.rejects(f.ask(''), /input/);
  await assert.rejects(f.ask('a'.repeat(2001)), /input/);
  assert.equal(f.workers.length, 0);
  for (const [event, value, expected] of [
    ['message', { text: '' }, /provider/],
    ['message', { error: 'setup' }, /setup/],
    ['exit', 1, /provider/],
    ['error', new Error('browser gagal'), /provider/],
  ]) {
    const pending = f.ask('halo');
    f.workers.at(-1).emit(event, value);
    await assert.rejects(pending, expected);
  }
  assert.equal(f.stopped, 4);
});

test('AI menerapkan jeda setelah permintaan', async () => {
  let clock = 100;
  const f = fixture({ cooldownMs: 1000, now: () => clock });
  const pending = f.ask('halo');
  f.workers[0].emit('message', { text: 'Hai' });
  await pending;
  await assert.rejects(f.ask('lagi'), /busy/);
  clock += 1000;
  const next = f.ask('lagi');
  f.workers[1].emit('message', { text: 'Hai lagi' });
  await next;
});

test('command AI memvalidasi input sebelum memanggil scraper', async () => {
  const replies = [];
  const message = { reply: async (text) => replies.push(text) };
  await ai(message, { text: '', usedPrefix: '.', command: 'ai' });
  await ai(message, { text: 'a'.repeat(2001), usedPrefix: '.', command: 'miku' });
  assert.match(replies[0], /\.ai jelaskan/);
  assert.match(replies[1], /terlalu panjang/);
});
