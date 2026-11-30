import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { levelFromExp, roleForLevel } from './levelling.js';
import { log } from './print.js';

const object = (value) => value && typeof value === 'object' && !Array.isArray(value);
const nonnegative = (value, fallback = 0) => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;

export function normalizeData(data) {
  const result = object(data) ? data : {};
  for (const key of ['users', 'chats', 'settings']) if (!object(result[key])) result[key] = {};
  return result;
}

export function ensureUser(data, jid, config) {
  const user = object(data.users[jid]) ? data.users[jid] : {};
  user.exp = nonnegative(user.exp);
  user.limit = nonnegative(user.limit, config.database.defaultLimit);
  user.level = levelFromExp(user.exp, config.levelMultiplier);
  user.role = roleForLevel(user.level);
  user.premiumTime = nonnegative(user.premiumTime);
  user.banned = user.banned === true;
  user.registered = user.registered === true;
  data.users[jid] = user;
  return user;
}

export function ensureChat(data, jid) {
  const chat = object(data.chats[jid]) ? data.chats[jid] : {};
  chat.isBanned = chat.isBanned === true;
  chat.mutegc = chat.mutegc === true;
  data.chats[jid] = chat;
  return chat;
}

export function ensureSettings(data, jid, config) {
  const settings = object(data.settings[jid]) ? data.settings[jid] : {};
  if (![1, 2, 3].includes(settings.menuStyle)) settings.menuStyle = config.menuStyle;
  if (!Array.isArray(settings.owners)) settings.owners = [];
  data.settings[jid] = settings;
  return settings;
}

export async function loadDatabase(filename, config, logger = log, driver) {
  await mkdir(dirname(filename), { recursive: true });
  if (!driver) {
    const { Low, JSONFile } = await import('lowdb');
    driver = new Low(new JSONFile(filename));
  }
  // JSON rusak dibiarkan utuh agar data lama tidak tertimpa.
  await driver.read();
  driver.data = normalizeData(driver.data);
  let writes = Promise.resolve();

  const write = () => {
    const task = writes.then(() => driver.write());
    writes = task.catch(() => {});
    return task;
  };

  await write();
  const timer = setInterval(() => write().catch((error) => logger.error('db', 'Gagal menyimpan database.', error)), config.database.saveIntervalMs);
  timer.unref();

  return {
    get data() {
      return driver.data;
    },
    write,
    async close() {
      clearInterval(timer);
      await write();
    },
  };
}
