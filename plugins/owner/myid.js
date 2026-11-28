async function handler(message, { isOwner }) {
  const ids = [message.sender, message.senderRaw, message.senderAlt].filter(Boolean);
  const jid = ids.find((id) => id.endsWith('@s.whatsapp.net')) || '-';
  const lid = ids.find((id) => id.endsWith('@lid')) || '-';
  await message.reply(`JID: ${jid}\nLID: ${lid}\nisOwner: ${isOwner ? 'true' : 'false'}`);
}

handler.help = ['myid'];
handler.tags = ['owner'];
handler.command = /^myid$/i;
handler.limit = false;
handler.register = false;
export default handler;
