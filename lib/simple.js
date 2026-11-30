import { readFile } from 'node:fs/promises';
import { basename, extname } from 'node:path';

export function decodeJid(jid = '') {
  return typeof jid === 'string' ? jid.replace(/:\d+@/, '@').replace('@c.us', '@s.whatsapp.net') : '';
}

export function unwrapMessage(message) {
  let content = message || {};
  for (let count = 0; count < 8; count++) {
    const wrapper = content.ephemeralMessage || content.viewOnceMessage || content.viewOnceMessageV2 ||
      content.viewOnceMessageV2Extension || content.documentWithCaptionMessage;
    if (!wrapper?.message) break;
    content = wrapper.message;
  }
  return content;
}

export function messageText(content) {
  const response = content.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson;
  if (response) {
    try {
      const parsed = typeof response === 'string' ? JSON.parse(response) : response;
      if (typeof parsed.id === 'string') return parsed.id;
    } catch {}
  }
  return content.conversation || content.extendedTextMessage?.text || content.imageMessage?.caption ||
    content.videoMessage?.caption || content.buttonsResponseMessage?.selectedButtonId ||
    content.listResponseMessage?.singleSelectReply?.selectedRowId || content.templateButtonReplyMessage?.selectedId || '';
}

export function extendSocket(conn, { store } = {}) {
  conn.decodeJid = decodeJid;
  conn.resolveJid = async (jid) => {
    const normalized = decodeJid(jid);
    if (!normalized.endsWith('@lid')) return normalized;
    const mapped = store?.aliases.get(normalized);
    if (mapped) return mapped;
    try {
      const pn = await conn.signalRepository?.lidMapping?.getPNForLID(normalized);
      if (pn) {
        store?.link(normalized, pn);
        return decodeJid(pn);
      }
    } catch {}
    return normalized;
  };
  conn.sendFile = async (jid, source, filename = '', caption = '', quoted, options = {}) => {
    const sourceName = typeof source === 'string' ? /^https?:\/\//.test(source) ? new URL(source).pathname : source : 'file';
    const resolvedName = filename || basename(sourceName);
    const extension = extname(resolvedName).toLowerCase();
    const media = Buffer.isBuffer(source) ? source : /^https?:\/\//.test(source) ? { url: source } : await readFile(source);
    const audioMime = { '.ogg': 'audio/ogg; codecs=opus', '.m4a': 'audio/mp4', '.wav': 'audio/wav', '.mp3': 'audio/mpeg' };
    const payload = /\.(jpe?g|png|webp)$/.test(extension) ? { image: media, caption } :
      audioMime[extension] ? { audio: media, mimetype: audioMime[extension] } :
      /\.(mp4|mov)$/.test(extension) ? { video: media, caption } : { document: media, fileName: basename(resolvedName), caption };
    return conn.sendMessage(jid, { ...payload, ...options }, { quoted });
  };
  return conn;
}

export async function serialize(conn, raw) {
  const key = raw.key || {};
  const content = unwrapMessage(raw.message);
  const chat = decodeJid(key.remoteJid);
  const isGroup = chat.endsWith('@g.us');
  const senderRaw = key.fromMe ? conn.user?.id : isGroup ? key.participant : key.remoteJid;
  const senderAlt = isGroup ? key.participantAlt : key.remoteJidAlt;
  const sender = await conn.resolveJid(senderAlt || senderRaw);
  const quotedInfo = Object.values(content).find((value) => value?.contextInfo)?.contextInfo;
  const message = {
    ...raw,
    key,
    chat,
    sender,
    senderRaw: decodeJid(senderRaw),
    senderAlt: decodeJid(senderAlt),
    isGroup,
    fromMe: key.fromMe === true,
    text: messageText(content),
    name: raw.pushName || sender.split('@')[0],
    mentionedJid: quotedInfo?.mentionedJid || [],
    content,
  };
  message.reply = (text, options = {}) => conn.sendMessage(chat, { text: String(text), ...options }, { quoted: raw });
  message.react = (text) => conn.sendMessage(chat, { react: { text: String(text), key } });
  return message;
}
