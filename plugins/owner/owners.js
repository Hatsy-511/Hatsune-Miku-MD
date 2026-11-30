function normalizeOwner(value) {
  const owner = String(value || '').trim().replace(/^\+/, '');
  if (/^[1-9]\d{6,14}$/.test(owner)) return `${owner}@s.whatsapp.net`;
  if (/^[1-9]\d{6,14}@s\.whatsapp\.net$/.test(owner)) return owner;
  return null;
}

async function handler(message, { command, args, config, settings, db, usedPrefix }) {
  const configured = [...new Set([...(config.owner || []), ...(config.rowners || [])].map(normalizeOwner).filter(Boolean))];
  const extras = [...new Set((settings.owners || []).map(normalizeOwner).filter(Boolean))];
  if (command === 'listowner') {
    await message.reply(`Owner utama:\n${configured.length ? configured.map((id) => id.split('@')[0]).join('\n') : '(kosong)'}\n\nOwner tambahan:\n${extras.length ? extras.map((id) => id.split('@')[0]).join('\n') : '(belum ada)'}`);
    return;
  }

  if (args.length !== 1) {
    await message.reply(`Gunakan ${usedPrefix}${command} nomor`);
    return;
  }
  const owner = normalizeOwner(args[0]);
  if (!owner || !/^\+?[1-9]\d{6,14}$/.test(args[0])) {
    await message.reply('Nomor owner tidak valid. Gunakan nomor internasional, misalnya 6281234567890.');
    return;
  }
  if (command === 'addowner') {
    if (configured.includes(owner) || extras.includes(owner)) {
      await message.reply('Akun tersebut sudah terdaftar sebagai owner.');
      return;
    }
    settings.owners.push(owner);
  } else if (command === 'delowner') {
    if (configured.includes(owner)) {
      await message.reply('Owner utama tidak dapat dihapus dari daftar tambahan.');
      return;
    }
    if (!extras.includes(owner)) {
      await message.reply('Akun tersebut tidak ada di daftar owner tambahan.');
      return;
    }
    settings.owners = settings.owners.filter((value) => normalizeOwner(value) !== owner);
  }

  try {
    await db.write();
  } catch (error) {
    settings.owners = extras;
    throw error;
  }
  await message.reply(command === 'addowner' ? `Owner tambahan ditambahkan: ${owner.split('@')[0]}` : `Owner tambahan dihapus: ${owner.split('@')[0]}`);
}

handler.help = ['addowner <nomor>', 'delowner <nomor>', 'listowner'];
handler.tags = ['owner'];
handler.command = /^(addowner|delowner|listowner)$/i;
handler.rowner = true;
handler.limit = false;
handler.register = false;
export default handler;
