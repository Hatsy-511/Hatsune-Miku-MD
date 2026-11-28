function normalizeOwner(value) {
  const owner = String(value || '').trim().replace(/^\+/, '');
  if (/^\d{7,15}$/.test(owner)) return `${owner}@s.whatsapp.net`;
  if (/^\d{1,30}@(s\.whatsapp\.net|lid)$/.test(owner)) return owner;
  return null;
}

async function handler(message, { command, args, config, settings, db, usedPrefix }) {
  const configured = [...new Set([...(config.owner || []), ...(config.ownerLid || [])].map(normalizeOwner).filter(Boolean))];
  const extras = [...new Set((settings.owners || []).map(normalizeOwner).filter(Boolean))];
  if (command === 'listowner') {
    await message.reply(`Owner utama:\n${configured.length ? configured.join('\n') : '(kosong)'}\n\nOwner tambahan:\n${extras.length ? extras.join('\n') : '(belum ada)'}`);
    return;
  }

  if (args.length !== 1) {
    await message.reply(`Gunakan ${usedPrefix}${command} nomor`);
    return;
  }
  const owner = normalizeOwner(args[0]);
  if (!owner) {
    await message.reply('Nomor atau LID owner tidak valid.');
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

  try { await db.write(); }
  catch (error) {
    settings.owners = extras;
    throw error;
  }
  await message.reply(command === 'addowner' ? `Owner tambahan ditambahkan: ${owner}` : `Owner tambahan dihapus: ${owner}`);
}

handler.help = ['addowner <nomor>', 'delowner <nomor>', 'listowner'];
handler.tags = ['owner'];
handler.command = /^(addowner|delowner|listowner)$/i;
handler.rowner = true;
handler.limit = false;
handler.register = false;
export default handler;
