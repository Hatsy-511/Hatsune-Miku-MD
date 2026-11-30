import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import configTemplate from '../../config.js';
import menu, { collectCategories, buildMenu, smallCaps, categorySections } from '../../plugins/main/menu.js';
import setmenu from '../../plugins/owner/setmenu.js';
import example from '../../plugins/main/_example.js';
import { Button, ButtonV2 } from '../MessageBuilder.js';
import { loadDatabase, ensureSettings, normalizeData, ensureUser, ensureChat } from '../database.js';

const logger = { warn() {}, info() {}, error() {} };
function context() {
  const config = structuredClone(configTemplate);
  const plugins = new Map([['main/menu.js', menu], ['owner/setmenu.js', setmenu], ['main/_example.js', example]]);
  const data = normalizeData({});
  return {
    config, plugins, user: ensureUser(data, 'guest@s.whatsapp.net', config),
    usedPrefix: '.', isPrems: false, formatDate: () => 'waktu uji', text: '', logger,
    settings: { menuStyle: 1 }, conn: { user: { id: 'bot@s.whatsapp.net' } }, isOwner: true,
  };
}

test('kategori mengikuti tags plugin aktif, bukan folder, dan dashboard/config ikut dipakai', () => {
  const ctx = context();
  const custom = Object.assign(async () => {}, { help: ['uji'], tags: ['Kustom'], command: /^uji$/, premium: true, limit: true, owner: true, admin: true });
  ctx.plugins.set('folder-lain/uji.js', custom);
  const categories = collectCategories(ctx.plugins);
  assert.deepEqual([...categories.keys()], ['kustom', 'main', 'owner']);
  assert.equal(categories.get('main').length, 1);
  assert.equal(categories.has('folder-lain'), false);
  ctx.text = 'all';
  ctx.config.menu.cmenut = 'HEADER %category';
  const result = buildMenu({ name: 'Pengguna' }, ctx);
  assert.match(result.text, /HEADER/);
  assert.match(result.text, /\.uji ⓅⓁⓄⒶ/);
  assert.match(result.text, /XP: 0/);
  assert.doesNotMatch(result.text, /\.example/);
  assert.doesNotMatch(result.text, /https?:\/\//);
  ctx.text = 'kustom';
  const filtered = buildMenu({ name: 'Pengguna' }, ctx).text;
  assert.match(filtered, /\.uji/);
  assert.doesNotMatch(filtered, /\.setmenu/);
  assert.notEqual(smallCaps('menu'), 'menu');
});

test('menu utama dan kategori tidak dikenal tidak membocorkan kategori folder kosong', () => {
  const ctx = context();
  const result = buildMenu({ name: 'Pengguna' }, ctx).text;
  assert.match(result, /\.menu main/);
  assert.match(result, /\.menu owner/);
  assert.doesNotMatch(result, /\.menu ai/);
  ctx.text = 'tidak-ada';
  assert.match(buildMenu({ name: 'Pengguna' }, ctx).text, /Kategori tidak ditemukan/);
});

test('non-owner tidak melihat kategori owner dan mendapat dfail saat memanggilnya', async () => {
  const ctx = context();
  ctx.isOwner = false;
  assert.doesNotMatch(buildMenu({ name: 'Pengguna' }, ctx).text, /\.menu owner/);
  const failures = [];
  ctx.text = 'owner';
  ctx.dfail = async (flag) => failures.push(flag);
  await menu({ name: 'Pengguna', chat: 'chat', reply: async () => assert.fail('fallback dfail tidak semestinya') }, ctx);
  assert.deepEqual(failures, ['owner']);
});

test('style 1 mengirim selector native kategori dan tombol navigasi', async () => {
  const captures = [];
  class CaptureButton {
    constructor() { this.replies = []; this.sections = []; }
    setBody(body) { this.body = body; return this; }
    setFooter() { return this; }
    setTitle(title) { this.title = title; return this; }
    addSection(title, rows) { this.sections.push({ title, rows }); return this; }
    addReply(title, id) { this.replies.push({ title, id }); return this; }
    async send() { captures.push(this); }
  }
  const ctx = context();
  ctx.menuBuilders = { Button: CaptureButton, ButtonV2: CaptureButton };
  const message = { name: 'Pengguna', chat: 'chat', reply: async () => {} };
  await menu(message, ctx);
  assert.equal(captures[0].title, 'Pilih Kategori');
  assert.deepEqual(captures[0].sections.map((section) => section.title), ['🎧 Menu umum', '👑 Khusus owner', '↩ Navigasi']);
  assert.ok(captures[0].sections[1].rows.some((row) => row.id === '.menu owner'));
  assert.equal(captures[0].sections.at(-1).rows.at(-1).id, '.menu all');
  assert.deepEqual(captures[0].replies[0], { title: 'Semua menu', id: '.menu all' });

  ctx.text = 'main';
  await menu(message, ctx);
  assert.deepEqual(captures[1].replies, [
    { title: 'Kembali ke menu utama', id: '.menu' },
  ]);
  assert.equal(captures[1].sections.at(-1).rows[0].id, '.menu');
});

test('daftar grup kategori menghormati izin, prefix, dan batas 10 baris', () => {
  const ctx = context();
  ctx.isOwner = false;
  const visible = buildMenu({ name: 'Pengguna' }, ctx).categories;
  const sections = categorySections(visible, ctx.config, '!');
  assert.equal(sections.some((section) => section.title.includes('owner')), false);
  assert.equal(sections[0].rows[0].id, '!menu main');
  const many = new Map(Array.from({ length: 30 }, (_, i) => [`tag${i}`, [menu]]));
  for (const selected of ['', 'all']) {
    const rows = categorySections(many, ctx.config, '!', selected).flatMap((section) => section.rows);
    assert.equal(rows.length, 10);
    assert.equal(rows.at(-1).id, '!menu all');
    if (selected) assert.equal(rows.at(-2).id, '!menu');
  }
});

test('Button dan ButtonV2 membuat payload native serta memakai relay socket', async () => {
  const calls = [];
  const conn = { user: { id: 'bot@s.whatsapp.net' }, async relayMessage(...args) { calls.push(args); } };
  const generateMessage = (jid, payload) => ({ key: { id: 'sent', remoteJid: jid }, message: payload });
  await new Button(conn, { generateMessage }).setBody('Menu').setFooter('Footer').addReply('Semua', '.menu all').send('chat');
  const buttons = calls[0][1].viewOnceMessage.message.interactiveMessage.nativeFlowMessage.buttons;
  assert.equal(buttons[0].name, 'quick_reply');
  assert.equal(JSON.parse(buttons[0].buttonParamsJson).id, '.menu all');
  await new ButtonV2(conn, { generateMessage }).setTitle('Pilih Kategori').addSection('Aktif', [{ title: 'Main', id: '.menu main' }])
    .addReply('Semua menu', '.menu all').send('chat');
  const list = calls[1][1].viewOnceMessage.message.interactiveMessage.nativeFlowMessage.buttons[0];
  assert.equal(list.name, 'single_select');
  assert.equal(JSON.parse(list.buttonParamsJson).sections[0].rows[0].id, '.menu main');
  const all = calls[1][1].viewOnceMessage.message.interactiveMessage.nativeFlowMessage.buttons[1];
  assert.equal(all.name, 'quick_reply');
  assert.equal(JSON.parse(all.buttonParamsJson).id, '.menu all');
});

test('ketiga gaya menu memilih transport yang benar dan fallback ketika gagal', async () => {
  for (const style of [1, 2, 3]) {
    const ctx = context();
    ctx.settings.menuStyle = style;
    const transports = [];
    const replies = [];
    class FakeButton {
      setBody() { return this; }
      setFooter() { return this; }
      addReply() { return this; }
      setTitle() { return this; }
      addSection() { return this; }
      async send() { transports.push(this.constructor.name); }
    }
    class FakeList extends FakeButton {}
    ctx.menuBuilders = { Button: FakeButton, ButtonV2: FakeList };
    ctx.loadThumbnail = async () => Buffer.from('thumbnail-uji');
    ctx.conn.sendMessage = async (jid, payload) => {
      assert.equal(payload.contextInfo.externalAdReply.renderLargerThumbnail, true);
      assert.equal(payload.contextInfo.externalAdReply.sourceUrl, undefined);
      transports.push('preview');
    };
    const message = { name: 'Pengguna', chat: 'chat', reply: async (text) => replies.push(text) };
    await menu(message, ctx);
    assert.deepEqual(transports, [style === 2 ? 'preview' : 'FakeList']);
    assert.equal(replies.length, 0);
    FakeButton.prototype.send = async () => { throw new Error('tombol gagal'); };
    ctx.loadThumbnail = async () => { throw new Error('gambar gagal'); };
    await menu(message, ctx);
    assert.match(replies.join(''), /\.menu all/);
  }
});

test('setmenu 1/2/3 tersimpan dan dipakai sesudah database dimuat ulang', async (context) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'hatsune-miku-db-'));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const filename = path.join(directory, 'database.json');
  const config = structuredClone(configTemplate);
  const driver = () => ({
    data: null,
    async read() {
      try { this.data = JSON.parse(await readFile(filename, 'utf8')); }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
    },
    async write() { await writeFile(filename, JSON.stringify(this.data)); },
  });
  for (const style of [1, 2, 3]) {
    const db = await loadDatabase(filename, config, logger, driver());
    const settings = ensureSettings(db.data, 'bot@s.whatsapp.net', config);
    await setmenu({ reply: async () => {} }, { args: [String(style)], settings, db, usedPrefix: '.', command: 'setmenu' });
    await db.close();
    const restarted = await loadDatabase(filename, config, logger, driver());
    assert.equal(ensureSettings(restarted.data, 'bot@s.whatsapp.net', config).menuStyle, style);
    await restarted.close();
  }
  await writeFile(filename, '{rusak');
  await assert.rejects(loadDatabase(filename, config, logger, driver()));
  assert.equal(await readFile(filename, 'utf8'), '{rusak');
});

test('setmenu tanpa arg menampilkan style aktif dan tombol untuk tiga style', async () => {
  let captured;
  class FakeButton {
    constructor() { this.replies = []; }
    setBody(body) { this.body = body; return this; }
    setFooter() { return this; }
    addReply(title, id) { this.replies.push({ title, id }); return this; }
    async send() { captured = this; }
  }
  await setmenu.call({}, { chat: 'chat' }, {
    args: [], usedPrefix: '.', command: 'setmenu', settings: { menuStyle: 2 },
    menuBuilders: { Button: FakeButton },
  });
  assert.match(captured.body, /Style 2/);
  assert.deepEqual(captured.replies.map(({ title, id }) => [title, id]), [
    ['Style 1', '.setmenu 1'], ['Style 2', '.setmenu 2'], ['Style 3', '.setmenu 3'],
  ]);
});

test('setmenu menolak nilai tidak valid dan mengembalikan setting jika penyimpanan gagal', async () => {
  const settings = { menuStyle: 1 };
  let writes = 0;
  const db = { async write() { writes++; throw new Error('disk penuh'); } };
  const ctx = { settings, db, usedPrefix: '.', command: 'setmenu' };
  await setmenu({ reply: async () => {} }, { ...ctx, args: ['4'] });
  assert.equal(writes, 0);
  await assert.rejects(setmenu({ reply: async () => {} }, { ...ctx, args: ['3'] }), /disk penuh/);
  assert.equal(settings.menuStyle, 1);
});

test('skema default pengguna/chat/settings melengkapi data lama yang tidak valid', () => {
  const config = structuredClone(configTemplate);
  const data = normalizeData({ users: { guest: { exp: -10, limit: 'rusak', registered: true } }, chats: [] });
  const user = ensureUser(data, 'guest', config);
  assert.deepEqual(user, { exp: 0, limit: config.database.defaultLimit, level: 0, role: 'Beginner', premiumTime: 0, banned: false, registered: true });
  assert.deepEqual(ensureChat(data, 'chat'), { isBanned: false, mutegc: false });
  data.settings.bot = { menuStyle: 999 };
  assert.equal(ensureSettings(data, 'bot', config).menuStyle, 1);
});
