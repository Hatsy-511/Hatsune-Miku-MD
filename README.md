# HATSUNE MIKU MD

Core WhatsApp multi-device dan menu, Node.js >=20, ESM. Kode kembali ke root/`lib/`/`plugins/`; `src/` hanya untuk aset statis. Pengaturan tetap di `config.js` dan perilaku command tidak diubah.

```text
hatsune-miku-md/
├── index.js, main.js, handler.js, config.js
├── package.json, README.md, .gitignore
├── Dockerfile, docker-compose.yml, .dockerignore
├── lib/           simple.js, database.js, MessageBuilder.js, levelling.js, print.js, store.js
│   └── testing/   pemeriksa sintaks dan pengujian regresi (tooling pengembangan)
├── plugins/
│   ├── main/      menu.js, _example.js (disabled)
│   ├── owner/     setmenu.js
│   └── 25 kategori lain, masing-masing kosong dengan .gitkeep
├── media/         gambar dan audio menu bila tersedia
├── json/          database.json dibuat saat runtime, diabaikan Git
├── src/           hanya font, gambar, SVG, atau aset statis lain
├── sessions/      sesi WhatsApp, diabaikan Git
└── tmp/           berkas sementara, diabaikan Git
```

Dari root proyek:

```sh
npm install
node index.js
# alternatif: npm start
npm run check
npm test
```

`index.js` menampilkan banner HATSUNE MIKU MD lalu mem-fork `./main.js`. Path plugin, media, dan data ditentukan berdasarkan lokasi proyek, bukan current working directory. Loader memindai `plugins/**/*.js` dan mendeteksi tambah/ubah/hapus tanpa restart. `handler.js` mempertahankan pipeline izin, LID, self/public, ban, mute, limit, dan XP.

Atur `OWNER_NUMBER` dan `BOT_NUMBER` di `.env`; `.env.example` menyediakan placeholder. `OWNER_NUMBER` menjadi owner utama, sedangkan `BOT_NUMBER` hanya dipakai untuk pairing. Jika `BOT_NUMBER` kosong, nomor diminta lewat terminal. Kode custom opsional tepat 8 karakter huruf/angka. QR: `login.method: 'qr'` atau `node index.js --qr`. Tidak ada nomor/token bawaan di kode. Nama bot, banner, menu, dan watermark/footer konsisten HATSUNE MIKU MD.

Data aktif: `json/database.json`, `sessions/`, `tmp/`. DB disimpan berkala dan saat berhenti. Untuk upgrade dari layout sebelumnya, startup memindahkan data `src/data/` dan database legacy di root ke lokasi baru jika belum ada tujuan. Dua sumber database atau sumber/tujuan yang sama-sama ada ditolak sebelum ada file dipindahkan. Sesi dan DB tidak ditimpa. Jalankan hanya satu proses per sesi.

Command tetap `.menu`, `.menu <tag>`, `.menu all`, dan `.setmenu 1|2|3` khusus owner. Gaya tersimpan per akun bot dan bertahan setelah restart: 1 tombol, 2 preview thumbnail besar, 3 daftar kategori. Gagal mengirim tombol/media beralih ke teks. Template tampilan, `menuLink`, dan `menuFooter` dari config; tanpa tautan promo bawaan. Nama aset kompatibilitas `media/ryo.jpg` dan `media/tes.mp3` dipertahankan; audio tidak dikirim otomatis.

Kontrak plugin tetap: default export `handler(m, ctx)`, `help[]`, `tags[]`, `command` (string/RegExp/array), opsional `customPrefix`, hook `all`/`before`, flag `owner`, `rowner`, `mods`, `premium`, `group`, `private`, `admin`, `botAdmin`, `limit`, `register`, `disabled`. Plugin bawaan berada di kategori sesuai tags. Menu mengambil kategori dari tags aktif. Template disabled tidak tampil. Plugin rusak terisolasi; perubahan helper/config memerlukan restart.

Prefix mendukung string, array, regex, atau string kosong. Self hanya mengizinkan owner dari akun terpisah; pesan bot sendiri diabaikan. Ban diblokir diam-diam, mute grup tetap mengizinkan owner/admin. Hak berbasis LID hanya diberikan jika identitas/pemetaan diketahui. `limit: true` berbiaya 1, angka berarti biaya custom, owner/premium bebas biaya. Biaya dikembalikan saat handler gagal dan XP hanya bertambah setelah sukses. Small caps hanya untuk label, command tetap bisa disalin.

Docker opsional:

```sh
docker compose build
docker compose run --rm bot
# Setelah pairing selesai: Ctrl+C, lalu
docker compose up -d
docker compose logs -f bot
```

Compose memasang `config.js` read-only. File config pribadi, sesi, database, dan tmp tidak dimasukkan ke image. Data Docker memakai named volumes yang terpisah dari folder lokal; migrasi dari proses non-Docker memerlukan penyalinan backup DB/sesi ke volumes lebih dahulu. Jangan menjalankan dua proses dengan sesi yang sama. Untuk Docker tanpa Compose, config juga wajib di-bind-mount ke `/app/config.js`. Menghapus container tidak dimaksudkan menghapus volumes; jangan gunakan `down -v` jika ingin mempertahankan sesi.

Batas verifikasi:
- `./ref` dan `../ref` tidak tersedia. Layout target menjadi acuan. Tidak ada main obfuscated yang dibaca atau disalin. Media asli belum tersedia, sehingga gambar/audio palsu tidak dibuat. Website lama tetap di direktori induk, di luar bot.
- Dependensi tetap delapan paket semula, tanpa tambahan fitur AI/downloader/sticker/game/RPG atau kategori lain. Tidak ada command registrasi, premium/ban, atau reset limit terjadwal.
- Instalasi sebelumnya terhalang DNS registry (`EAI_AGAIN`). Pairing/QR dan pengiriman WhatsApp nyata perlu akses jaringan dan dependensi terpasang. Tes memakai socket/transport serta driver DB yang diinjeksi; tidak menggantikan uji Baileys/lowdb nyata. Status pemeriksaan terbaru dilaporkan saat penyerahan.
- Cache ESM versi plugin lama bertahan sampai proses direstart. List menampilkan maksimal 10 baris; kategori lain tetap bisa dipanggil lewat teks. Auth multi-file ditujukan untuk starter lokal.

Jangan commit konfigurasi pribadi, sesi, database, atau token. Data runtime dan .env diabaikan Git.
