async function handler(message, { args, usedPrefix, command, settings, db }) {
  if (args.length !== 1 || !/^[123]$/.test(args[0])) {
    await message.reply(`Gunakan ${usedPrefix}${command} 1|2|3\n1: Tombol\n2: Thumbnail besar\n3: Daftar kategori`);
    return;
  }
  const previous = settings.menuStyle;
  settings.menuStyle = Number(args[0]);
  try { await db.write(); }
  catch (error) { settings.menuStyle = previous; throw error; }
  await message.reply(`Gaya menu ${settings.menuStyle} tersimpan. Gunakan ${usedPrefix}menu untuk melihatnya.`);
}
handler.help = ['setmenu 1|2|3'];
handler.tags = ['owner'];
handler.command = /^setmenu$/i;
handler.owner = true;
handler.register = false;
export default handler;
