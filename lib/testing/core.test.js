import test from 'node:test';
import assert from 'node:assert/strict';
import configTemplate from '../../config.js';
import { restartDelay } from '../../index.js';
import { loginOptions, createLoginHandler } from '../../main.js';
import { matchPrefix, matchCommand, createHandler, defaultDfail } from '../../handler.js';
import { extendSocket, serialize, messageText, decodeJid } from '../simple.js';
import { createStore } from '../store.js';
import { normalizeData, ensureUser } from '../database.js';
import myid from '../../plugins/owner/myid.js';
import ownerCommands from '../../plugins/owner/owners.js';

const logger = { info() {}, warn() {}, error() {} };
let nextId = 0;
function fixture(plugin, edits = {}) {
  const config = structuredClone(configTemplate);
  const replies = [];
  const store = createStore();
  const db = { data: normalizeData(null), async write() {} };
  const conn = extendSocket({
    user: { id: 'bot:1@s.whatsapp.net', lid: 'bot@lid' },
    async sendMessage(jid, payload) { replies.push(payload); },
    async groupMetadata() { return { participants: [] }; },
  }, { store });
  const runtime = { config, db, store, logger, registry: { plugins: new Map([['main/test.js', plugin]]) }, ...edits };
  const handle = createHandler(runtime);
  const raw = (text = '.run', extra = {}) => ({ key: { remoteJid: 'guest@s.whatsapp.net', id: `msg-${nextId++}`, ...extra }, message: { conversation: text } });
  return { config, db, store, conn, runtime, handle, replies, raw };
}

test('prefix string/array/regex/kosong dan command semua bentuk', () => {
  assert.equal(matchPrefix('..menu', ['.', '..']), '..');
  assert.equal(matchPrefix('!menu', /^[.!]/g), '!');
  assert.equal(matchPrefix('x!menu', /!/), null);
  assert.equal(matchPrefix('menu', ''), '');
  assert.equal(matchPrefix('menu', '.'), null);
  for (const command of ['MENU', 'menu', 'help']) assert.ok(matchCommand(['menu', /^help$/ig], command));
});

test('backoff launcher mulai 3 detik dan berhenti pada 30 detik', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 20].map(restartDelay), [3000, 6000, 12000, 24000, 30000, 30000]);
});

test('login membersihkan nomor dan memvalidasi custom code', () => {
  assert.deepEqual(loginOptions({ method: 'pairing', phoneNumber: '+1 (234) 567-8901', pairingCode: 'abcdefgh' }),
    { method: 'pairing', phoneNumber: '12345678901', pairingCode: 'ABCDEFGH' });
  assert.equal(loginOptions({ method: 'pairing' }, { qr: true }).method, 'qr');
  assert.throws(() => loginOptions({ method: 'pairing', pairingCode: 'short' }));
  assert.throws(() => loginOptions({ method: 'pairing', phoneNumber: '0123456789' }));
});

test('pairing menunggu QR-ready, meminta sekali, dan menampilkan XXXX-XXXX', async () => {
  const output = [];
  let requests = 0;
  const state = { creds: { registered: false } };
  const handle = createLoginHandler({
    state, login: { method: 'pairing', phoneNumber: 'nomor-uji', pairingCode: 'ABCDEFGH' },
    printPairing: (code) => output.push(code), printQR: () => assert.fail(), onError: (error) => { throw error; },
  });
  const conn = { async requestPairingCode(phone, customCode) {
    assert.equal(phone, 'nomor-uji');
    assert.equal(customCode, 'ABCDEFGH');
    requests++;
    return 'ABCD1234';
  } };
  await handle({ connection: 'connecting' }, conn);
  assert.equal(requests, 0);
  await Promise.all([handle({ qr: 'ready' }, conn), handle({ qr: 'ready-again' }, conn)]);
  assert.equal(requests, 1);
  assert.deepEqual(output, ['ABCD-1234']);
  state.creds.registered = true;
  await handle({ qr: 'stale' }, conn);
  assert.equal(requests, 1);
});

test('login QR memperbarui QR tanpa pairing dan kegagalan pairing diteruskan dengan jelas', async () => {
  const output = [];
  const options = { state: { creds: { registered: false } }, printPairing: () => assert.fail(), onError: (error) => output.push(error.message) };
  const qr = createLoginHandler({ ...options, login: { method: 'qr' }, printQR: (value) => output.push(value) });
  await qr({ qr: 'qr-ready' }, { requestPairingCode: () => assert.fail() });
  assert.equal(output[0], 'qr-ready');
  const pairing = createLoginHandler({ ...options, login: { method: 'pairing' } });
  await pairing({ qr: 'ready' }, { requestPairingCode: async () => { throw new Error('koneksi putus'); } });
  assert.equal(output[1], 'koneksi putus');
});

test('serialize unwrap, LID, reply, react, dan jawaban interaktif', async () => {
  const fake = fixture(async () => {});
  fake.store.link('guest@lid', 'guest@s.whatsapp.net');
  const raw = fake.raw('', { remoteJid: 'guest@lid' });
  raw.message = { ephemeralMessage: { message: { extendedTextMessage: { text: '.run halo' } } } };
  const message = await serialize(fake.conn, raw);
  assert.equal(message.sender, 'guest@s.whatsapp.net');
  assert.equal(message.text, '.run halo');
  await message.reply('balas');
  await message.react('✅');
  assert.equal(fake.replies[0].text, 'balas');
  assert.equal(fake.replies[1].react.text, '✅');
  assert.equal(messageText({ interactiveResponseMessage: { nativeFlowResponseMessage: { paramsJson: '{"id":".menu owner"}' } } }), '.menu owner');
  assert.equal(messageText({ listResponseMessage: { singleSelectReply: { selectedRowId: '.menu all' } } }), '.menu all');
  assert.equal(messageText({ buttonsResponseMessage: { selectedButtonId: '.menu main' } }), '.menu main');
  assert.equal(messageText({ templateButtonReplyMessage: { selectedId: '.menu owner' } }), '.menu owner');
  assert.equal(decodeJid('bot:4@s.whatsapp.net'), 'bot@s.whatsapp.net');
});

test('semua flag izin menolak sebelum handler berjalan dengan dfail Indonesia', async () => {
  for (const flag of ['owner', 'rowner', 'mods', 'premium', 'group', 'admin', 'botAdmin', 'register']) {
    let executed = false;
    const plugin = Object.assign(async () => { executed = true; }, { command: 'run', [flag]: true });
    const fake = fixture(plugin);
    await fake.handle(fake.raw(), fake.conn);
    assert.equal(executed, false, flag);
    assert.ok(fake.replies[0]?.text.length > 10, flag);
  }
  const plugin = Object.assign(async () => assert.fail('private tidak boleh berjalan di grup'), { command: 'run', private: true });
  const fake = fixture(plugin);
  await fake.handle(fake.raw('.run', { remoteJid: 'group@g.us', participant: 'guest@s.whatsapp.net' }), fake.conn);
  assert.match(fake.replies[0].text, /pribadi/);
  for (const flag of ['disabled', 'limit', 'banned', 'isBanned', 'mutegc', 'self']) {
    await defaultDfail(flag, { reply: async (text) => assert.ok(text.length > 10) });
  }
});

test('fromMe dianggap owner; deduplikasi, ban, mute, dan disabled tetap berlaku', async () => {
  let executed = 0;
  const plugin = Object.assign(async () => { executed++; }, { command: 'run' });
  const fake = fixture(plugin);
  await fake.handle(fake.raw('.run', { fromMe: true }), fake.conn);
  assert.equal(executed, 1);
  fake.config.public = false;
  await fake.handle(fake.raw(), fake.conn);
  fake.config.public = true;
  const user = ensureUser(fake.db.data, 'guest@s.whatsapp.net', fake.config);
  user.banned = true;
  await fake.handle(fake.raw(), fake.conn);
  user.banned = false;
  fake.db.data.chats['guest@s.whatsapp.net'] = { isBanned: true };
  await fake.handle(fake.raw(), fake.conn);
  fake.db.data.chats['group@g.us'] = { mutegc: true };
  await fake.handle(fake.raw('.run', { remoteJid: 'group@g.us', participant: 'guest@s.whatsapp.net' }), fake.conn);
  fake.db.data.chats['guest@s.whatsapp.net'].isBanned = false;
  plugin.disabled = true;
  await fake.handle(fake.raw(), fake.conn);
  assert.equal(executed, 1);
  plugin.disabled = false;
  const raw = fake.raw();
  await fake.handle(raw, fake.conn);
  await fake.handle(raw, fake.conn);
  assert.equal(executed, 2);
});

test('LID grup dikenali sebagai owner dan admin setelah metadata dipetakan', async () => {
  let received;
  const plugin = Object.assign(async (message, context) => { received = context; }, { command: /^run$/, owner: true, admin: true, botAdmin: true });
  const fake = fixture(plugin);
  fake.config.public = false;
  fake.config.owner = ['owner@s.whatsapp.net'];
  fake.conn.groupMetadata = async () => ({ participants: [
    { id: 'owner@lid', phoneNumber: 'owner@s.whatsapp.net', admin: 'admin' },
    { id: 'bot@lid', phoneNumber: 'bot@s.whatsapp.net', admin: 'admin' },
  ] });
  await fake.handle(fake.raw('.run', { remoteJid: 'group@g.us', participant: 'owner@lid' }), fake.conn);
  assert.equal(received?.isOwner, true);
  assert.equal(received?.isAdmin, true);
  assert.equal(received?.isBotAdmin, true);
});

test('owner nomor dikenali melalui pemetaan LID, DB tambahan, dan myid', async () => {
  const fake = fixture(myid);
  fake.config.owner = ['628000000000'];
  await fake.handle(fake.raw('.myid', { remoteJid: '628000000000@s.whatsapp.net' }), fake.conn);
  assert.match(fake.replies[0].text, /JID: 628000000000@s.whatsapp.net/);
  assert.match(fake.replies[0].text, /isOwner: true/);

  fake.config.owner = [];
  fake.config.owner = ['628000000000'];
  fake.store.link('123456@lid', '628000000000@s.whatsapp.net');
  await fake.handle(fake.raw('.myid', { remoteJid: '123456@lid' }), fake.conn);
  assert.match(fake.replies[1].text, /LID: 123456@lid/);
  assert.match(fake.replies[1].text, /isOwner: true/);

  fake.config.owner = [];
  fake.db.data.settings['bot@s.whatsapp.net'] = { owners: ['628000000001@s.whatsapp.net'] };
  await fake.handle(fake.raw('.myid', { remoteJid: '628000000001@s.whatsapp.net' }), fake.conn);
  assert.match(fake.replies[2].text, /isOwner: true/);

  await fake.handle(fake.raw('.myid'), fake.conn);
  assert.match(fake.replies[3].text, /isOwner: false/);
});

test('addowner hanya root owner dan menyimpan owner tambahan ke setting bot', async () => {
  const fake = fixture(ownerCommands);
  fake.config.owner = ['628000000000'];
  await fake.handle(fake.raw('.addowner 628000000001', { remoteJid: '628000000000@s.whatsapp.net' }), fake.conn);
  assert.deepEqual(fake.db.data.settings['bot@s.whatsapp.net'].owners, ['628000000001@s.whatsapp.net']);
  assert.match(fake.replies[0].text, /ditambahkan/);

  const other = fake.raw('.addowner 628000000002', { remoteJid: '628000000001@s.whatsapp.net' });
  await fake.handle(other, fake.conn);
  assert.match(fake.replies[1].text, /pemilik utama/);
  assert.deepEqual(fake.db.data.settings['bot@s.whatsapp.net'].owners, ['628000000001@s.whatsapp.net']);
  await fake.handle(fake.raw('.listowner', { remoteJid: '628000000000@s.whatsapp.net' }), fake.conn);
  assert.match(fake.replies[2].text, /628000000001/);
  assert.doesNotMatch(fake.replies[2].text, /@lid|@s\.whatsapp\.net/);
  await fake.handle(fake.raw('.delowner 628000000001', { remoteJid: '628000000000@s.whatsapp.net' }), fake.conn);
  assert.deepEqual(fake.db.data.settings['bot@s.whatsapp.net'].owners, []);
});

test('custom prefix dan hook before/all bekerja serta error hook terisolasi', async () => {
  const visited = [];
  const first = Object.assign(async () => assert.fail(), { command: 'run', all: async () => visited.push('all'), before: async () => true });
  const fake = fixture(first);
  const second = Object.assign(async (message, context) => visited.push(context.text), { command: ['run'], customPrefix: '!' });
  fake.runtime.registry.plugins.set('second.js', second);
  await fake.handle(fake.raw('!run halo dunia'), fake.conn);
  assert.deepEqual(visited, ['all', 'halo dunia']);
  first.before = async () => { throw new Error('hook rusak'); };
  await fake.handle(fake.raw('!run tetap jalan'), fake.conn);
  assert.equal(visited.at(-1), 'tetap jalan');
});

test('customPrefix yang mencakup seluruh pesan tetap bisa mendispatch command kosong', async () => {
  let executed = false;
  const plugin = Object.assign(async () => { executed = true; }, { customPrefix: /^halo$/i, command: /^$/ });
  const fake = fixture(plugin);
  await fake.handle(fake.raw('Halo'), fake.conn);
  assert.equal(executed, true);
});

test('sendFile mengenali nama dan MIME dari sumber tanpa nama file eksplisit', async () => {
  const fake = fixture(async () => {});
  await fake.conn.sendFile('chat', 'https://example.invalid/image.jpg?version=1');
  assert.deepEqual(fake.replies[0].image, { url: 'https://example.invalid/image.jpg?version=1' });
  await fake.conn.sendFile('chat', Buffer.from('audio-uji'), 'uji.wav');
  assert.equal(fake.replies[1].mimetype, 'audio/wav');
});

test('limit paralel direservasi, refund saat gagal, XP hanya sesudah sukses', async () => {
  let started;
  let finish;
  const ready = new Promise((resolve) => { started = resolve; });
  const blocker = new Promise((resolve) => { finish = resolve; });
  let executed = 0;
  const plugin = Object.assign(async () => { executed++; started(); await blocker; throw new Error('gagal'); }, { command: 'run', limit: true });
  const fake = fixture(plugin);
  const user = ensureUser(fake.db.data, 'guest@s.whatsapp.net', fake.config);
  user.limit = 1;
  const first = fake.handle(fake.raw(), fake.conn);
  await ready;
  await fake.handle(fake.raw(), fake.conn);
  assert.equal(executed, 1);
  assert.equal(user.limit, 0);
  finish();
  await first;
  assert.equal(user.limit, 1);
  assert.equal(user.exp, 0);
  const success = Object.assign(async () => {}, { command: 'run', limit: true });
  fake.runtime.registry.plugins.set('main/test.js', success);
  await fake.handle(fake.raw(), fake.conn);
  assert.equal(user.limit, 0);
  assert.equal(user.exp, fake.config.expPerCommand);
});


test('command owner menerima nomor dan menolak LID/JID tanpa mengubah daftar', async () => {
  const fake = fixture(ownerCommands);
  fake.config.owner = ['628000000000'];
  for (const input of ['123456789@lid', '628000000001@s.whatsapp.net', '081234567890']) {
    await fake.handle(fake.raw(`.addowner ${input}`, { remoteJid: '628000000000@s.whatsapp.net' }), fake.conn);
    assert.match(fake.replies.at(-1).text, /Nomor owner tidak valid/);
    assert.deepEqual(fake.db.data.settings['bot@s.whatsapp.net'].owners, []);
  }
  await fake.handle(fake.raw('.addowner +628000000001', { remoteJid: '628000000000@s.whatsapp.net' }), fake.conn);
  assert.deepEqual(fake.db.data.settings['bot@s.whatsapp.net'].owners, ['628000000001@s.whatsapp.net']);
  assert.doesNotMatch(fake.replies.at(-1).text, /@lid|@s\.whatsapp\.net/);
});

test('LID tanpa pemetaan tidak mendapat hak owner dari angka yang sama', async () => {
  const fake = fixture(myid);
  fake.config.owner = ['628000000000'];
  await fake.handle(fake.raw('.myid', { remoteJid: '628000000000@lid' }), fake.conn);
  assert.match(fake.replies.at(-1).text, /isOwner: false/);
});
