import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Button, ButtonV2 } from '../../lib/MessageBuilder.js';
import { xpRange } from '../../lib/levelling.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const alphabet = 'abcdefghijklmnopqrstuvwxyz';
const caps = Array.from('ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ');
export const smallCaps = (value) => String(value).replace(/[a-z]/gi, (letter) => caps[alphabet.indexOf(letter.toLowerCase())]);
const fill = (template, values) => String(template).replace(/%(category|command|flags|prefix|tag|count)/g, (_, key) => values[key] ?? '');
const commandCount = (group) => new Set(group.flatMap((plugin) => plugin.help)).size;

export function collectCategories(plugins) {
  const categories = new Map();
  for (const plugin of plugins.values()) {
    if (plugin.disabled || !plugin.command || !plugin.help?.length) continue;
    for (const tag of new Set((plugin.tags || []).map((value) => value.trim().toLowerCase()).filter(Boolean))) {
      const group = categories.get(tag) || [];
      group.push(plugin);
      categories.set(tag, group);
    }
  }
  return new Map([...categories].sort(([left], [right]) => left.localeCompare(right)));
}

export function buildMenu(message, context) {
  const { config, user, usedPrefix, isPrems, formatDate, plugins } = context;
  const selected = context.text.trim().toLowerCase();
  const allCategories = collectCategories(plugins);
  const categories = new Map([...allCategories].filter(([tag]) => tag !== 'owner' || context.isOwner === true));
  const heading = (value) => config.menu.smallCaps ? smallCaps(value) : String(value);
  const range = xpRange(user.level, config.levelMultiplier);
  const progress = Math.max(0, Math.min(1, (user.exp - range.min) / (range.max - range.min)));
  const filled = Math.round(progress * 10);
  const commands = commandCount([...new Set([...categories.values()].flat())]);
  const lines = [
    `🎧 *${heading(config.menu.title || config.name)}*`,
    `${heading('Your virtual companion')} ♪`,
    '━━━━━━━━━━━━━━━━━━',
    `Halo, *${String(message.name || 'Pengguna').replace(/[\r\n]/g, ' ')}* 👋`,
    `◷ ${formatDate()}`,
    '',
    `╭─〔 ${heading('Profil kamu')} 〕`,
    `│ ${heading('Role')}: ${heading(user.role)} · ${isPrems ? 'Premium' : 'Free'}`,
    `│ ${heading('Level')}: ${user.level} · ${heading('Limit')}: ${isPrems ? '∞' : user.limit}`,
    `│ XP: ${user.exp} · ${Math.round(progress * 100)}%`,
    `│ ${'▰'.repeat(filled)}${'▱'.repeat(10 - filled)} → Lv. ${user.level + 1}`,
    '╰─────────────────',
    '',
    `*${categories.size} ${heading('kategori')} · ${commands} ${heading('perintah')}*`,
    '',
  ];
  if (!selected) {
    lines.push(fill(config.menu.dmenut, { category: heading('Kategori menu') }));
    for (const [tag, group] of categories) lines.push(fill(config.menu.categoryLine, { prefix: usedPrefix, tag, count: commandCount(group) }));
    lines.push(`│ ${usedPrefix}menu all`, config.menu.dmenuf);
    lines.push('', `↳ Ketik *${usedPrefix}menu main* untuk membuka kategori.`, 'Atau pilih kategori lewat tombol di bawah.');
  } else if (selected !== 'all' && !categories.has(selected)) {
    lines.push(`Kategori tidak ditemukan. Gunakan ${usedPrefix}menu untuk melihat kategori aktif.`);
  } else {
    for (const [tag, group] of categories) {
      if (selected !== 'all' && selected !== tag) continue;
      lines.push(fill(config.menu.cmenut, { category: heading(tag), count: commandCount(group) }));
      for (const plugin of group) {
        const flags = `${plugin.premium ? 'Ⓟ' : ''}${plugin.limit ? 'Ⓛ' : ''}${plugin.owner || plugin.rowner ? 'Ⓞ' : ''}${plugin.admin || plugin.botAdmin ? 'Ⓐ' : ''}`;
        for (const command of plugin.help) lines.push(fill(config.menu.cmenub, { command: `${usedPrefix}${command}`, flags }));
      }
      lines.push(config.menu.cmenuf, '');
    }
    lines.push(`↳ *${usedPrefix}menu* untuk kembali ke menu utama.`);
  }
  if (selected === 'all' || categories.has(selected)) lines.push('', 'Ⓟ Premium  Ⓛ Limit  Ⓞ Owner  Ⓐ Admin');
  lines.push('', '━━━━━━━━━━━━━━━━━━');
  if (config.menuFooter) lines.push(`♪ ${config.menuFooter}`);
  if (config.menuLink) lines.push(config.menuLink);
  return { text: lines.join('\n'), categories };
}

async function plainReply(message, text) {
  const characters = Array.from(text);
  for (let offset = 0; offset < characters.length; offset += 3500) await message.reply(characters.slice(offset, offset + 3500).join(''));
}

async function thumbnail(config) {
  const input = await readFile(path.resolve(root, config.menuThumbnail));
  const sharp = (await import('sharp')).default;
  return sharp(input).resize(1024, 1024, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 75 }).toBuffer();
}

export function categorySections(categories, config, prefix, selected = '') {
  const sections = [];
  // Maksimal 10 baris total, termasuk navigasi. Kategori lain tetap ada di teks.
  const entries = [...categories].slice(0, selected ? 8 : 9);
  for (const [title, ownerOnly] of [['🎧 Menu umum', false], ['👑 Khusus owner', true]]) {
    const rows = entries.filter(([tag]) => (tag === 'owner') === ownerOnly).map(([tag, group]) => ({
      title: `${config.menu.smallCaps ? smallCaps(tag) : tag} · ${commandCount(group)} perintah`,
      id: `${prefix}menu ${tag}`,
    }));
    if (rows.length) sections.push({ title, rows });
  }
  const rows = [{ title: 'Semua menu', id: `${prefix}menu all` }];
  if (selected) rows.unshift({ title: 'Menu utama', id: `${prefix}menu` });
  sections.push({ title: '↩ Navigasi', rows });
  return sections;
}

async function handler(message, context) {
  const { conn, config, settings, usedPrefix, logger } = context;
  const builders = context.menuBuilders || { Button, ButtonV2 };
  const selected = context.text.trim().toLowerCase();
  if (selected === 'owner' && !context.isOwner) {
    await (context.dfail || ((flag, target) => target.reply('Perintah ini khusus owner bot.')))('owner', message, conn);
    return;
  }
  const menu = buildMenu(message, context);
  if (Array.from(menu.text).length > 6000) return plainReply(message, menu.text);
  // Semua gaya memakai caption dan kategori yang sama agar fallback tidak kehilangan isi.
  try {
    if (settings.menuStyle === 2 && !selected) {
      const preview = { title: config.name, body: config.menuFooter, thumbnail: await (context.loadThumbnail || thumbnail)(config), mediaType: 1, renderLargerThumbnail: true };
      if (config.menuLink) preview.sourceUrl = config.menuLink;
      await conn.sendMessage(message.chat, { text: menu.text, contextInfo: { externalAdReply: preview } }, { quoted: message });
    } else {
      const selector = new builders.ButtonV2(conn).setBody(menu.text).setFooter(config.menuFooter).setTitle('Pilih Kategori');
      for (const section of categorySections(menu.categories, config, usedPrefix, selected)) {
        selector.addSection(section.title, section.rows);
      }
      if (selected) selector.addReply('Kembali ke menu utama', `${usedPrefix}menu`);
      else if (settings.menuStyle === 1) selector.addReply('Semua menu', `${usedPrefix}menu all`);
      await selector.send(message.chat, { quoted: message });
    }
  } catch (error) {
    logger.warn('plugin', 'Menu media/tombol gagal; beralih ke teks.', error);
    await plainReply(message, menu.text);
  }
}

handler.help = ['menu', 'menu <tag>', 'menu all'];
handler.tags = ['main'];
handler.command = /^(menu|help)$/i;
handler.limit = false;
handler.register = false;
export default handler;
