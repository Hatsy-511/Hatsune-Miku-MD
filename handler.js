import { serialize, decodeJid } from './lib/simple.js';
import { ensureUser, ensureChat, ensureSettings } from './lib/database.js';
import { levelFromExp, roleForLevel } from './lib/levelling.js';
import { printMessage } from './lib/print.js';

export function matchPrefix(text, pattern) {
  if (Array.isArray(pattern)) {
    for (const candidate of [...pattern].sort((left, right) => String(right).length - String(left).length)) {
      const match = matchPrefix(text, candidate);
      if (match !== null) return match;
    }
    return null;
  }
  if (pattern instanceof RegExp) {
    const match = new RegExp(pattern.source, pattern.flags.replace(/[gy]/g, '')).exec(text);
    return match?.index === 0 ? match[0] : null;
  }
  return typeof pattern === 'string' && text.startsWith(pattern) ? pattern : null;
}

export function matchCommand(pattern, command) {
  if (Array.isArray(pattern)) return pattern.some((entry) => matchCommand(entry, command));
  if (pattern instanceof RegExp) return new RegExp(pattern.source, pattern.flags.replace(/[gy]/g, '')).test(command);
  return typeof pattern === 'string' && pattern.toLowerCase() === command.toLowerCase();
}

export async function defaultDfail(flag, message) {
  const reasons = {
    owner: 'Perintah ini khusus owner bot.',
    rowner: 'Perintah ini khusus pemilik utama bot.',
    mods: 'Perintah ini khusus moderator bot.',
    premium: 'Perintah ini khusus pengguna premium.',
    group: 'Perintah ini hanya dapat digunakan di grup.',
    private: 'Perintah ini hanya dapat digunakan di chat pribadi.',
    admin: 'Perintah ini khusus admin grup.',
    botAdmin: 'Bot harus menjadi admin grup untuk menjalankan perintah ini.',
    limit: 'Limit kamu tidak cukup untuk menjalankan perintah ini.',
    register: 'Kamu belum terdaftar. Hubungi owner bot.',
    disabled: 'Perintah ini sedang dinonaktifkan.',
    banned: 'Kamu diblokir dari penggunaan bot.',
    isBanned: 'Bot dinonaktifkan di chat ini.',
    mutegc: 'Bot sedang dibisukan di grup ini.',
    self: 'Bot sedang dalam mode self.',
  };
  await message.reply(reasons[flag] || 'Kamu tidak memiliki izin menjalankan perintah ini.');
}

function deniedFlag(plugin, context) {
  const checks = [
    ['rowner', context.isROwner],
    ['owner', context.isOwner],
    ['mods', context.isMods],
    ['premium', context.isPrems],
    ['group', context.message.isGroup],
    ['private', !context.message.isGroup],
    ['admin', context.message.isGroup && context.isAdmin],
    ['botAdmin', context.message.isGroup && context.isBotAdmin],
    ['register', context.user.registered || context.isOwner],
  ];
  return checks.find(([flag, permitted]) => plugin[flag] && !permitted)?.[0];
}

function configuredJids(values) {
  return (Array.isArray(values) ? values : []).map((value) => {
    const id = String(value).trim().replace(/^\+/, '');
    return id.includes('@') ? decodeJid(id) : `${id}@s.whatsapp.net`;
  }).filter((value) => value !== '@s.whatsapp.net');
}

async function knownIds(values, conn) {
  const result = new Set();
  for (const value of values.filter(Boolean)) {
    const id = decodeJid(value);
    result.add(id);
    if (id.endsWith('@lid')) {
      try {
        result.add(decodeJid(await conn.resolveJid(id)));
      } catch {}
    }
  }
  return result;
}

export function createHandler(runtime) {
  const seen = new Set();
  return async function handle(raw, conn) {
    // Tolak broadcast sebelum menjalankan hook plugin apa pun.
    if (!raw.message || !raw.key?.remoteJid || !raw.key?.id) return;
    if (/@(broadcast|newsletter)$/.test(raw.key.remoteJid)) return;
    const identity = `${raw.key.remoteJid}:${raw.key.participant || ''}:${raw.key.id}`;
    if (seen.has(identity)) return;
    seen.add(identity);
    if (seen.size > 2000) seen.delete(seen.values().next().value);

    const { config, db, store, logger } = runtime;
    const message = await serialize(conn, raw);
    let groupMetadata = { participants: [] };
    if (message.isGroup) {
      try {
        groupMetadata = await store.groupMetadata(conn, message.chat);
      } catch (error) {
        logger.warn('conn', 'Metadata grup tidak tersedia; hak admin ditolak secara aman.', error);
      }
    }
    const participants = groupMetadata.participants || [];
    for (const participant of participants) {
      store.link(participant.lid || participant.id, participant.phoneNumber);
    }
    message.sender = await conn.resolveJid(message.sender);
    const botJid = await conn.resolveJid(conn.user?.id || '');
    const settings = ensureSettings(db.data, botJid, config);
    const roots = await knownIds([
      ...configuredJids(config.owner), ...configuredJids(config.rowners),
    ], conn);
    const senderIds = await knownIds([
      message.sender, message.senderRaw, message.senderAlt,
      raw.key.participant, raw.key.participantAlt, raw.key.remoteJidAlt,
      ...(raw.key.fromMe ? [conn.user?.id, conn.user?.lid] : []),
    ], conn);
    const extraOwners = await knownIds(configuredJids(settings.owners), conn);
    const isROwner = !raw.key.fromMe && [...senderIds].some((jid) => roots.has(jid));
    const isOwner = raw.key.fromMe === true || isROwner || [...senderIds].some((jid) => extraOwners.has(jid));
    if (!config.public && !isOwner) return;
    const user = ensureUser(db.data, message.sender, config);
    const chat = ensureChat(db.data, message.chat);
    const admins = new Set();
    for (const participant of participants) {
      if (!participant.admin) continue;
      for (const jid of [participant.id, participant.phoneNumber, participant.lid].filter(Boolean)) {
        admins.add(await conn.resolveJid(jid));
      }
    }
    const context = {
      conn,
      config,
      db,
      store,
      logger,
      message,
      user,
      chat,
      settings,
      botJid,
      participants,
      groupMetadata,
      plugins: runtime.registry.plugins,
      isOwner,
      isROwner,
      isMods: isOwner || (await Promise.all(configuredJids(config.mods).map((jid) => conn.resolveJid(jid)))).includes(message.sender),
      isPrems: isOwner || user.premiumTime > Date.now(),
      isAdmin: admins.has(message.sender),
      isBotAdmin: admins.has(botJid),
      formatDate: runtime.formatDate || (() => new Date().toLocaleString('id-ID', { timeZone: config.timezone })),
    };
    const fail = runtime.dfail || global.dfail || defaultDfail;
    context.dfail = fail;
    if (user.banned && !isOwner) return;
    if (chat.isBanned && !isOwner) return;
    if (message.isGroup && chat.mutegc && !isOwner && !context.isAdmin) return;
    const hasPrefix = matchPrefix(message.text, config.prefix) !== null ||
      [...runtime.registry.plugins.values()].some((plugin) => !plugin.disabled && plugin.customPrefix !== undefined && matchPrefix(message.text, plugin.customPrefix) !== null);
    if (hasPrefix || config.debug) printMessage(message, logger, { groupName: groupMetadata.subject || groupMetadata.name || '' });

    for (const [filename, plugin] of runtime.registry.plugins) {
      if (plugin.disabled) continue;
      const usedPrefix = matchPrefix(message.text, plugin.customPrefix ?? config.prefix);
      const body = usedPrefix === null ? '' : message.text.slice(usedPrefix.length).trim();
      const command = body.split(/\s+/, 1)[0]?.toLowerCase() || '';
      const text = body.slice(command.length).trim();
      const args = text ? text.split(/\s+/) : [];
      const selected = usedPrefix !== null && (Boolean(command) || plugin.customPrefix !== undefined) && matchCommand(plugin.command, command);
      const denied = deniedFlag(plugin, context);
      const ctx = { ...context, usedPrefix: usedPrefix ?? '', command, text, args, filename };
      if (denied) {
        if (selected) {
          await fail(denied, message, conn);
          return;
        }
        continue;
      }
      try {
        if (typeof plugin.all === 'function') await plugin.all.call(conn, message, ctx);
        if (typeof plugin.before === 'function' && await plugin.before.call(conn, message, ctx)) continue;
      } catch (error) {
        logger.error('plugin', `${filename}: ${error.message}`, error);
        continue;
      }
      if (!selected) continue;
      const rawCost = plugin.limit === true ? 1 : Number(plugin.limit || 0);
      const cost = context.isPrems ? 0 : Number.isFinite(rawCost) ? Math.max(0, Math.floor(rawCost)) : 0;
      if (user.limit < cost) {
        await fail('limit', message, conn);
        return;
      }
      // Reservasi sinkron mencegah dua command paralel memakai limit yang sama.
      user.limit -= cost;
      try {
        await plugin.call(conn, message, ctx);
        user.exp += config.expPerCommand;
        user.level = levelFromExp(user.exp, config.levelMultiplier);
        user.role = roleForLevel(user.level);
      } catch (error) {
        user.limit += cost;
        logger.error('plugin', `${filename}: ${error.message}`, error);
        await message.reply('Terjadi kesalahan saat menjalankan perintah. Silakan hubungi owner.').catch(() => {});
      }
      return;
    }
  };
}

global.dfail ??= defaultDfail;
