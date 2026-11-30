import { decodeJid } from './simple.js';

export function createStore({ maxMessages = 1000 } = {}) {
  const messages = new Map();
  const aliases = new Map();
  const groups = new Map();
  return {
    aliases,
    link(lid, pn) {
      if (!lid?.endsWith('@lid') || !pn?.endsWith('@s.whatsapp.net')) return;
      aliases.set(decodeJid(lid), decodeJid(pn));
      if (aliases.size > 10000) aliases.delete(aliases.keys().next().value);
    },
    remember(message) {
      const key = message.key;
      if (!key?.id) return;
      messages.set(`${key.remoteJid}:${key.id}`, message.message);
      if (messages.size > maxMessages) messages.delete(messages.keys().next().value);
      this.link(key.participant, key.participantAlt);
      this.link(key.remoteJid, key.remoteJidAlt);
    },
    getMessage(key) {
      return messages.get(`${key.remoteJid}:${key.id}`);
    },
    async groupMetadata(conn, jid) {
      const cached = groups.get(jid);
      if (cached && Date.now() - cached.time < 60000) return cached.value;
      const value = await conn.groupMetadata(jid);
      groups.set(jid, { time: Date.now(), value });
      if (groups.size > 500) groups.delete(groups.keys().next().value);
      return value;
    },
    invalidate(jid) {
      groups.delete(jid);
    },
  };
}
