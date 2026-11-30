// Template ini tidak aktif dan tidak muncul di menu sampai disabled diubah menjadi false.
async function handler(message, { text }) {
  await message.reply(text || 'Contoh handler inti.');
}

handler.help = ['example <teks>'];
handler.tags = ['main'];
handler.command = /^example$/i;
handler.disabled = true;
handler.owner = false;
handler.rowner = false;
handler.mods = false;
handler.premium = false;
handler.group = false;
handler.private = false;
handler.admin = false;
handler.botAdmin = false;
handler.limit = false;
handler.register = false;
// customPrefix opsional: string, array, RegExp, atau string kosong.
handler.before = async function () { return false; };
handler.all = async function () {};
export default handler;
