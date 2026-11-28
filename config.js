import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const envFile = fileURLToPath(new URL('./.env', import.meta.url));
try {
  if (typeof process.loadEnvFile === 'function') process.loadEnvFile(envFile);
  else {
    const contents = readFileSync(envFile, 'utf8');
    for (const line of contents.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2].replace(/^(?:"(.*)"|'(.*)')$/, (_, double, single) => double ?? single);
    }
  }
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const owner = String(process.env.OWNER_NUMBER || '').split(',').map((number) => number.trim().replace(/^\+/, '')).filter(Boolean);

export default {
  name: 'HATSUNE MIKU MD',
  owner,
  ownerLid: [],
  rowners: owner,
  mods: [],
  prefix: ['.'],
  public: true,
  login: { method: 'pairing', phoneNumber: process.env.BOT_NUMBER || '', pairingCode: '' },
  timezone: 'Asia/Jakarta',
  debug: false,
  logLevel: 'info',
  printMessages: false,
  database: { saveIntervalMs: 30000, defaultLimit: 25 },
  plugins: { pollIntervalMs: 1200 },
  expPerCommand: 5,
  levelMultiplier: 100,
  menuStyle: 1,
  menuLink: '',
  menuFooter: 'HATSUNE MIKU MD',
  menuThumbnail: 'media/ryo.jpg',
  menuAudio: 'media/tes.mp3',
  menu: {
    dmenut: '╭──〔 %category 〕', dmenub: '│ %command %flags', dmenuf: '╰────────────',
    cmenut: '╭──〔 %category 〕', cmenub: '│ %command %flags', cmenuf: '╰────────────',
    categoryLine: '│ %prefixmenu %tag', title: 'HATSUNE MIKU MD', smallCaps: true,
  },
};
