import { readdir, stat, mkdir, rm, rename, rmdir } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import config from './config.js';
import { loadDatabase, ensureSettings } from './lib/database.js';
import { extendSocket } from './lib/simple.js';
import { createStore } from './lib/store.js';
import { createHandler, defaultDfail } from './handler.js';
import { log } from './lib/print.js';

const root = fileURLToPath(new URL('./', import.meta.url));

function projectPaths(projectRoot) {
  const data = path.join(projectRoot, 'json');
  return {
    root: projectRoot,
    data,
    plugins: path.join(projectRoot, 'plugins'),
    sessions: path.join(projectRoot, 'sessions'),
    tmp: path.join(projectRoot, 'tmp'),
    database: path.join(data, 'database.json'),
  };
}

export const runtimePaths = Object.freeze(projectPaths(root));

async function exists(filename) {
  try {
    await stat(filename);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

export async function prepareDataDirectories(projectRoot = root) {
  const paths = projectPaths(projectRoot);
  await mkdir(paths.data, { recursive: true, mode: 0o700 });
  const moves = [];
  const destinations = new Set();
  for (const [legacy, destination] of [
    ['database.json', paths.database],
    ['src/data/database.json', paths.database],
    ['src/data/sessions', paths.sessions],
    ['src/data/tmp', paths.tmp],
  ]) {
    const source = path.join(projectRoot, legacy);
    if (!await exists(source)) continue;
    if (await exists(destination) || destinations.has(destination)) throw new Error(`Data lama dan baru sama-sama ada: ${legacy}. Gabungkan secara manual sebelum menjalankan bot.`);
    moves.push([source, destination]);
    destinations.add(destination);
  }
  // Semua konflik diperiksa dahulu; database/sesi baru tidak boleh tertimpa.
  for (const [source, destination] of moves) await rename(source, destination);
  // Hanya hapus direktori legacy yang benar-benar kosong; berkas lain tetap utuh.
  try {
    await rmdir(path.join(projectRoot, 'src', 'data'));
  } catch (error) {
    if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes(error.code)) throw error;
  }
  await mkdir(paths.sessions, { recursive: true, mode: 0o700 });
  await mkdir(paths.tmp, { recursive: true });
  return paths;
}

async function pluginFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.filter((entry) => !entry.name.startsWith('.')).map(async (entry) => {
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) return pluginFiles(filename);
    return entry.isFile() && entry.name.endsWith('.js') ? [filename] : [];
  }));
  return nested.flat().sort();
}

export class PluginLoader {
  constructor(directory, { logger = log, interval = 1200 } = {}) {
    this.directory = directory;
    this.logger = logger;
    this.interval = interval;
    this.plugins = new Map();
    this.revisions = new Map();
    this.pending = Promise.resolve();
    this.version = 0;
    this.closed = false;
    this.initialized = false;
  }

  reload() {
    const operation = this.pending.then(() => this.scan());
    this.pending = operation.catch(() => {});
    return operation;
  }

  async scan() {
    if (this.closed) return;
    const initial = !this.initialized;
    const files = await pluginFiles(this.directory);
    const present = new Set(files.map((filename) => path.relative(this.directory, filename).split(path.sep).join('/')));
    for (const key of this.revisions.keys()) {
      if (!present.has(key)) {
        this.revisions.delete(key);
        this.plugins.delete(key);
      }
    }
    for (const filename of files) {
      const key = path.relative(this.directory, filename).split(path.sep).join('/');
      let revision;
      try {
        const info = await stat(filename, { bigint: true });
        revision = `${info.mtimeNs}:${info.ctimeNs}:${info.size}`;
        if (this.revisions.get(key) === revision) continue;
        this.revisions.set(key, revision);
        // Import ESM memvalidasi sintaks sebelum evaluasi, tanpa subproses tambahan.
        const plugin = (await import(`${pathToFileURL(filename).href}?revision=${revision}-${this.version++}`)).default;
        if (typeof plugin !== 'function') throw new Error('Default export harus berupa fungsi handler.');
        for (const field of ['help', 'tags']) {
          if (plugin[field] !== undefined && (!Array.isArray(plugin[field]) || plugin[field].some((value) => typeof value !== 'string'))) {
            throw new Error(`${field} harus berupa array string.`);
          }
        }
        if (plugin.command !== undefined && !this.validPattern(plugin.command)) throw new Error('command harus string, RegExp, atau array pola.');
        if (plugin.customPrefix !== undefined && !this.validPattern(plugin.customPrefix)) throw new Error('customPrefix tidak valid.');
        for (const hook of ['before', 'all']) if (plugin[hook] !== undefined && typeof plugin[hook] !== 'function') throw new Error(`${hook} harus fungsi.`);
        this.plugins.set(key, plugin);
        if (!initial) this.logger.info('plugin', `dimuat ulang ${key}`);
      } catch (error) {
        this.plugins.delete(key);
        this.logger.error('plugin', `${key}: ${error.message}`, error);
      }
    }
    this.plugins = new Map([...this.plugins].sort(([left], [right]) => left.localeCompare(right)));
    global.plugins = Object.fromEntries(this.plugins);
    if (initial) this.logger.info('plugin', `dimuat ${this.plugins.size} plugin`);
    this.initialized = true;
  }

  validPattern(pattern) {
    return typeof pattern === 'string' || pattern instanceof RegExp ||
      Array.isArray(pattern) && pattern.length > 0 && pattern.every((value) => this.validPattern(value));
  }

  async start() {
    await this.reload();
    // Poll rekursif juga bekerja pada host tanpa dukungan fs.watch rekursif.
    let scanning = false;
    this.timer = setInterval(async () => {
      if (scanning || this.closed) return;
      scanning = true;
      try {
        await this.reload();
      } catch (error) {
        this.logger.error('plugin', `Pemindaian plugin gagal: ${error.message}`, error);
      } finally {
        scanning = false;
      }
    }, this.interval);
    return this;
  }

  async close() {
    this.closed = true;
    clearInterval(this.timer);
    await this.pending;
  }
}

export function loginOptions(settings, options = {}) {
  const method = options.qr ? 'qr' : options.pairing ? 'pairing' : settings.method;
  if (!['pairing', 'qr'].includes(method)) throw new Error('login.method harus pairing atau qr.');
  const phoneNumber = String(settings.phoneNumber || '').replace(/\D/g, '');
  const pairingCode = String(settings.pairingCode || '').toUpperCase();
  if (pairingCode && !/^[A-Z0-9]{8}$/.test(pairingCode)) throw new Error('Kode pairing custom harus tepat 8 huruf/angka.');
  if (method === 'pairing' && phoneNumber && !/^[1-9]\d{6,14}$/.test(phoneNumber)) throw new Error('Nomor pairing harus internasional, misalnya diawali kode negara, tanpa awalan 0.');
  return { method, phoneNumber, pairingCode };
}

export function createLoginHandler({ login, state, printQR, printPairing, onError }) {
  let requested = false;
  return async (update, conn) => {
    if (!update.qr || state.creds.registered) return;
    if (login.method === 'qr') {
      printQR(update.qr);
      return;
    }
    if (requested) return;
    // Flag dipasang sebelum await agar dua event berdekatan tidak meminta dua kode.
    requested = true;
    try {
      const code = String(await conn.requestPairingCode(login.phoneNumber, login.pairingCode || undefined));
      if (!/^[a-z0-9]{8}$/i.test(code)) throw new Error('Server mengembalikan kode pairing yang tidak valid.');
      printPairing(`${code.slice(0, 4)}-${code.slice(4)}`);
    } catch (error) {
      await onError(error);
    }
  };
}

export async function start() {
  let modules;
  try {
    modules = await Promise.all(['baileys', 'pino', 'yargs/yargs', 'moment-timezone', 'qrcode-terminal'].map((name) => import(name)));
  } catch (error) {
    throw new Error(`Dependensi belum tersedia atau tidak kompatibel. Jalankan npm install. Detail: ${error.message}`);
  }
  const [baileys, pinoModule, yargsModule, momentModule, qrModule] = modules;
  const options = yargsModule.default(process.argv.slice(2)).option('qr', { type: 'boolean' })
    .option('pairing', { type: 'boolean' }).conflicts('qr', 'pairing').strict().help().parse();
  const logger = log;
  const baileysLogger = pinoModule.default({ level: config.debug ? 'warn' : 'silent' });
  if (![1, 2, 3].includes(config.menuStyle) || config.database.defaultLimit < 0 || config.database.saveIntervalMs < 1000 || config.plugins.pollIntervalMs < 100) {
    throw new Error('Pengaturan menuStyle, limit, atau interval tidak valid.');
  }
  for (const field of ['owner', 'rowners', 'mods']) {
    const pattern = field === 'mods' ? /^\d+(@s\.whatsapp\.net|@lid)?$/ : /^[1-9]\d{6,14}$/;
    if (!Array.isArray(config[field]) || config[field].some((value) => typeof value !== 'string' || !pattern.test(value))) {
      throw new Error(`config.${field} harus array string ${field === 'mods' ? 'nomor internasional atau JID' : 'nomor internasional tanpa +, JID, atau LID'}.`);
    }
  }
  const login = loginOptions(config.login, options);
  const paths = await prepareDataDirectories();
  const sessions = paths.sessions;
  const { state, saveCreds } = await baileys.useMultiFileAuthState(sessions);
  if (!state.creds.registered && login.method === 'pairing' && !login.phoneNumber) {
    if (!process.stdin.isTTY) throw new Error('Isi config.login.phoneNumber atau jalankan melalui terminal interaktif.');
    const terminal = createInterface({ input: process.stdin, output: process.stdout });
    try {
      login.phoneNumber = (await terminal.question('Masukkan nomor WhatsApp internasional: ')).replace(/\D/g, '');
    } finally {
      terminal.close();
    }
    if (!/^[1-9]\d{6,14}$/.test(login.phoneNumber)) throw new Error('Nomor pairing tidak valid; gunakan format internasional tanpa awalan 0.');
  }
  const db = await loadDatabase(paths.database, config, logger);
  const registry = new PluginLoader(paths.plugins, { logger, interval: config.plugins.pollIntervalMs });
  const store = createStore();
  global.db = db;
  global.config = config;
  global.dfail = defaultDfail;
  const handle = createHandler({
    config,
    db,
    registry,
    store,
    logger,
    formatDate: () => momentModule.default().tz(config.timezone).format('DD/MM/YYYY HH:mm:ss'),
  });
  let conn;
  let reconnectTimer;
  let stopping = false;
  let reconnectAttempt = 0;
  let credentialsPending = Promise.resolve();
  const running = new Set();

  async function stop(code = 0, removeSession = false) {
    if (stopping) return;
    stopping = true;
    clearTimeout(reconnectTimer);
    process.exitCode = code;
    conn?.end(new Error('Bot dihentikan.'));
    await registry.close();
    await Promise.allSettled([...running]);
    await credentialsPending;
    try {
      await db.close();
    } finally {
      if (removeSession) await rm(sessions, { recursive: true, force: true });
    }
  }

  const handleLogin = createLoginHandler({
    login,
    state,
    printQR: (qr) => qrModule.default.generate(qr, { small: true }),
    printPairing: (code) => log.pairing(code),
    onError: async (error) => {
      logger.error('pair', `Pairing gagal: ${error.message}`, error);
      await stop(78);
    },
  });

  function connect() {
    if (stopping) return;
    const current = extendSocket(baileys.default({
      auth: state, logger: baileysLogger, browser: baileys.Browsers.ubuntu('Chrome'),
      markOnlineOnConnect: false, syncFullHistory: false,
      getMessage: async (key) => store.getMessage(key),
      cachedGroupMetadata: async (jid) => store.groupMetadata(current, jid),
    }), { store });
    conn = current;
    store.link(current.user?.lid, current.user?.id);
    global.conn = conn;
    current.ev.on('creds.update', () => {
      if (stopping) return;
      credentialsPending = credentialsPending.then(saveCreds).catch((error) => {
        logger.error('sys', 'Gagal menyimpan sesi.', error);
        setImmediate(() => stop(78).catch((stopError) => logger.error('sys', 'Bot gagal berhenti.', stopError)));
      });
    });
    current.ev.on('group-participants.update', ({ id }) => store.invalidate(id));
    current.ev.on('groups.update', (groups) => groups.forEach(({ id }) => store.invalidate(id)));
    current.ev.on('lid-mapping.update', (mapping) => {
      for (const pair of Array.isArray(mapping) ? mapping : [mapping]) store.link(pair?.lid, pair?.pn);
    });
    current.ev.on('messages.upsert', ({ messages, type }) => {
      if (current !== conn || stopping || type !== 'notify') return;
      for (const message of messages) {
        store.remember(message);
        const task = handle(message, current).catch((error) => logger.error('sys', 'Pipeline pesan gagal.', error));
        running.add(task);
        task.finally(() => running.delete(task));
      }
    });
    current.ev.on('connection.update', (update) => {
      void (async () => {
        if (current !== conn || stopping) return;
        // QR event menandakan socket siap, baik untuk QR maupun pairing code.
        await handleLogin(update, current);
        if (stopping) return;
        if (update.connection === 'open') {
          reconnectAttempt = 0;
          store.link(current.user?.lid, current.user?.id);
          ensureSettings(db.data, await current.resolveJid(current.user.id), config);
          await db.write();
          const number = String(current.user?.id || '').split('@')[0].split(':')[0] || 'unknown';
          logger.ok('conn', `terhubung sebagai ${number}`);
          process.send?.('ready');
        }
        if (update.connection !== 'close') return;
        const status = update.lastDisconnect?.error?.output?.statusCode;
        const reason = baileys.DisconnectReason;
        if (status === reason.loggedOut) {
          logger.warn('conn', 'Akun logout; sesi dihapus. Jalankan ulang untuk login baru.');
          await stop(0, true);
          return;
        }
        if ([reason.badSession, reason.connectionReplaced, reason.forbidden, reason.multideviceMismatch].includes(status)) {
          logger.error('conn', `Sesi ditolak atau dipakai proses lain (status ${status}). Bot dihentikan.`);
          await stop(78);
          return;
        }
        const wait = status === reason.restartRequired ? 0 : Math.min(30000, 3000 * 2 ** Math.min(reconnectAttempt++, 4));
        logger.info('conn', `koneksi ulang dalam ${wait / 1000} detik (status ${status ?? 'unknown'})`);
        clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(() => {
          try {
            connect();
          } catch (error) {
            logger.error('conn', 'Koneksi ulang gagal.', error);
            void stop(1);
          }
        }, wait);
      })().catch((error) => {
        logger.error('conn', 'Event koneksi gagal.', error);
        void stop(1);
      });
    });
  }
  process.once('SIGINT', () => {
    void stop();
  });
  process.once('SIGTERM', () => {
    void stop();
  });
  process.on('message', (message) => {
    if (message === 'reset') process.send?.('reset');
  });

  try {
    await registry.start();
    connect();
  } catch (error) {
    await stop(78);
    throw error;
  }
  return { stop, registry, db };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  start().catch((error) => {
    log.error('sys', `Gagal memulai bot: ${error.message}`, error);
    process.exitCode = 78;
  });
}
