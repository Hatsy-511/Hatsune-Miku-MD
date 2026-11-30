// Isi nomor internasional tanpa tanda + atau awalan 0.
// Contoh format: 6281234567890. Beberapa owner dapat dimasukkan ke array.
const owner = [];

export default {
  name: 'HATSUNE MIKU MD',
  owner,
  rowners: owner,
  mods: [],
  prefix: ['.'],
  public: true,
  login: {
    method: 'pairing',
    phoneNumber: '', // Nomor akun bot, misalnya '6281234567890'; kosong = tanya lewat terminal.
    pairingCode: '',
  },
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
    dmenut: '╭─〔 %category 〕',
    dmenub: '│ %command %flags',
    dmenuf: '╰─────────────────',
    cmenut: '╭─〔 %category · %count perintah 〕',
    cmenub: '│ ◦ %command %flags',
    cmenuf: '╰─────────────────',
    categoryLine: '│ ◦ %prefixmenu %tag · %count',
    title: 'HATSUNE MIKU MD',
    smallCaps: true,
  },
};
