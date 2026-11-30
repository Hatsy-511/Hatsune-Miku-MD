import { Button } from '../../lib/MessageBuilder.js';

async function handler(message, { args, usedPrefix, command, settings, db, logger, menuBuilders }) {
  if (args.length === 0) {
    const active = `Gaya menu aktif: Style ${settings.menuStyle}. Pilih gaya baru:`;
    const MenuButton = menuBuilders?.Button || Button;
    try {
      await new MenuButton(this).setBody(active).setFooter('HATSUNE MIKU MD')
        .addReply('Style 1', `${usedPrefix}${command} 1`)
        .addReply('Style 2', `${usedPrefix}${command} 2`)
        .addReply('Style 3', `${usedPrefix}${command} 3`)
        .send(message.chat, { quoted: message });
    } catch (error) {
      logger?.warn?.('plugin', 'Tombol pemilihan gaya gagal; beralih ke teks.', error);
      await message.reply(`${active}\nGunakan ${usedPrefix}${command} 1|2|3`);
    }
    return;
  }
  if (args.length !== 1 || !/^[123]$/.test(args[0])) {
    await message.reply(`Gunakan ${usedPrefix}${command} 1|2|3\n1: Tombol\n2: Thumbnail besar\n3: Daftar kategori`);
    return;
  }
  const previous = settings.menuStyle;
  settings.menuStyle = Number(args[0]);
  try {
    await db.write();
  } catch (error) {
    settings.menuStyle = previous;
    throw error;
  }
  await message.reply(`Gaya menu ${settings.menuStyle} tersimpan. Gunakan ${usedPrefix}menu untuk melihatnya.`);
}

handler.help = ['setmenu 1|2|3'];
handler.tags = ['owner'];
handler.command = /^setmenu$/i;
handler.owner = true;
handler.register = false;
export default handler;
