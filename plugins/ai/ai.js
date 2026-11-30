import { askAI } from '../../lib/ai.js';

async function handler(message, { text, usedPrefix, command }) {
  if (!text.trim()) return message.reply(`🎧 Tanya Miku\n\nContoh: ${usedPrefix}${command} jelaskan apa itu JavaScript\n\nKirim satu pertanyaan per pesan, maksimal 2.000 karakter.`);
  if (text.length > 2000) return message.reply('Pertanyaan terlalu panjang. Maksimal 2.000 karakter.');
  let answer;
  try {
    answer = await askAI(text);
  } catch (error) {
    const replies = {
      busy: 'Miku sedang sibuk. Coba lagi beberapa saat ya.',
      timeout: 'Miku belum mendapat jawaban. Coba lagi sebentar ya.',
      setup: 'Fitur AI belum siap. Owner perlu menjalankan npm install dan memasang Chrome/Chromium serta Xvfb.',
    };
    return message.reply(replies[error.message] || 'Layanan AI sedang tidak tersedia. Coba lagi nanti ya.');
  }
  const characters = Array.from(`🎧 *Miku AI*\n\n${answer}`);
  for (let offset = 0; offset < characters.length; offset += 3500) {
    await message.reply(characters.slice(offset, offset + 3500).join(''));
  }
}

handler.help = ['ai <pertanyaan>'];
handler.tags = ['ai'];
handler.command = /^(ai|miku)$/i;
handler.limit = false;
export default handler;
