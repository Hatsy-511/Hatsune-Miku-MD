# HATSUNE MIKU MD

Pilihan interaktif menu sekarang dikelompokkan dalam bagian Menu umum, Khusus owner (hanya terlihat oleh owner), dan Navigasi. Halaman kategori menyediakan selector untuk pindah kategori serta tombol kembali. Style 1 dan 3 memakai daftar berkelompok; halaman utama Style 2 tetap memakai thumbnail. Total daftar dibatasi 10 baris termasuk navigasi, sementara semua kategori tetap tersedia lewat command teks. Validasi terbaru: 25 file lolos pemeriksaan sintaks dan 42 tes lulus; tampilan pada aplikasi WhatsApp belum diverifikasi langsung.

Command AI: `.ai <pertanyaan>` atau `.miku <pertanyaan>`, melalui scraper browser Duck.ai (`duck-ai` 1.0.0), tanpa API key atau akun. Jalankan `npm install` dan pasang Chrome/Chromium serta Xvfb (Debian/Ubuntu: `sudo apt-get install chromium xvfb xauth`). Dockerfile sudah menyertakan kebutuhan browser; rebuild image setelah upgrade. Browser memerlukan RAM tambahan; mode headless dapat ditolak situs. Integrasi ini tidak resmi dan dapat berhenti bekerja jika situs berubah atau membatasi akses.

Setiap command membuat percakapan baru; hanya teks pertanyaan yang dikirim ke Duck.ai, tanpa riwayat WhatsApp. Maksimal 2.000 karakter input, 12.000 karakter jawaban, satu permintaan aktif untuk seluruh bot, jeda 10 detik, dan timeout 90 detik. AI tidak memakai limit harian bot. Kegagalan layanan ditampilkan sebagai pesan untuk mencoba lagi. Tes otomatis memakai worker tiruan; bukan bukti koneksi Duck.ai atau pengiriman WhatsApp nyata.

Validasi integrasi AI: 25 file lolos pemeriksaan sintaks dan 41 tes lulus. Paket terpasang dan dapat diimpor. Uji browser tertahan karena Chromium/Xvfb belum terpasang; instalasi sistem membutuhkan password sudo. Setelah pemasangan lokal, bila browser tidak ditemukan, jalankan bot dengan `CHROME_PATH=/usr/bin/chromium npm start`. Audit npm saat integrasi melaporkan 12 temuan high, termasuk rantai dependensi browser serta sharp bawaan; belum seluruhnya tersedia perbaikan dari dependensi utama. Sumber scraper: https://github.com/gabrielmarisi/duck-ai.

Core WhatsApp multi-device dan menu, Node.js >=20, ESM. Kode kembali ke root/`lib/`/`plugins/`; `src/` hanya untuk aset statis. Pengaturan tetap di `config.js` dan perilaku command tidak diubah.

```text
hatsune-miku-md/
├── index.js, main.js, handler.js, config.js
├── package.json, README.md, .gitignore
├── Dockerfile, docker-compose.yml, .dockerignore
├── lib/           simple.js, database.js, MessageBuilder.js, levelling.js, print.js, store.js
│   └── testing/   pemeriksa sintaks dan pengujian regresi (tooling pengembangan)
├── plugins/
│   ├── ai/        ai.js (scraper Duck.ai tanpa API key)
│   ├── main/      menu.js, _example.js (disabled)
│   ├── owner/     setmenu.js, myid.js, owners.js
│   └── 24 kategori lain, masing-masing kosong dengan .gitkeep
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

Atur nomor langsung di `config.js`; bot tidak memuat `.env` atau membaca nomor dari variabel environment. Isi `const owner = ['6281234567890'];` untuk owner utama (bisa lebih dari satu), lalu isi `login.phoneNumber` dengan nomor akun bot untuk pairing. Gunakan format internasional tanpa tanda `+` atau awalan `0`. Jika `login.phoneNumber` kosong, nomor diminta lewat terminal interaktif. Nomor contoh harus diganti dengan nomor sendiri. Kode custom opsional tepat 8 karakter huruf/angka. QR: `login.method: 'qr'` atau `node index.js --qr`. Tidak ada nomor/token bawaan di kode. Nama bot, banner, menu, dan watermark/footer konsisten HATSUNE MIKU MD.

Data aktif: `json/database.json`, `sessions/`, `tmp/`. DB disimpan berkala dan saat berhenti. Untuk upgrade dari layout sebelumnya, startup memindahkan data `src/data/` dan database legacy di root ke lokasi baru jika belum ada tujuan. Dua sumber database atau sumber/tujuan yang sama-sama ada ditolak sebelum ada file dipindahkan. Sesi dan DB tidak ditimpa. Jalankan hanya satu proses per sesi.

Command menu: `.menu`, `.menu <tag>`, `.menu all`, dan `.setmenu 1|2|3` khusus owner. Gaya tersimpan per akun bot dan bertahan setelah restart: 1 tombol, 2 preview thumbnail besar, 3 daftar kategori. Gagal mengirim tombol/media beralih ke teks. Template tampilan, `menuLink`, dan `menuFooter` dari config; tanpa tautan promo bawaan. Nama aset kompatibilitas `media/ryo.jpg` dan `media/tes.mp3` dipertahankan; audio tidak dikirim otomatis.

Nomor owner di config dan command pengelolaan owner memakai nomor WhatsApp internasional, bukan LID/JID. `.listowner` menampilkan nomor biasa. Pemetaan LID dari pesan WhatsApp tetap ditangani internal secara otomatis jika tersedia; kamu tidak perlu mengisi LID.

Command identitas: `.myid` menampilkan JID, LID, dan status owner pengirim. Owner utama dapat memakai `.addowner <nomor>`, `.delowner <nomor>`, dan `.listowner`; owner tambahan disimpan per akun bot di database. Owner tambahan tidak dapat mengelola daftar owner, dan owner utama dari config tidak dapat dihapus lewat command.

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

Isi nomor owner dan nomor bot di `config.js` sebelum menjalankan Compose. Compose memasang file tersebut read-only ke `/app/config.js`; konfigurasi nomor tidak memakai environment. Setelah mengubah config, restart bot agar perubahan dimuat. File config pribadi, sesi, database, dan tmp tidak dimasukkan ke image. Data Docker memakai named volumes yang terpisah dari folder lokal; migrasi dari proses non-Docker memerlukan penyalinan backup DB/sesi ke volumes lebih dahulu. Jangan menjalankan dua proses dengan sesi yang sama. Untuk Docker tanpa Compose, config juga wajib di-bind-mount ke `/app/config.js`. Menghapus container tidak dimaksudkan menghapus volumes; jangan gunakan `down -v` jika ingin mempertahankan sesi.

Batas verifikasi:
- `./ref` dan `../ref` tidak tersedia. Layout target menjadi acuan. Tidak ada main obfuscated yang dibaca atau disalin. Media asli belum tersedia, sehingga gambar/audio palsu tidak dibuat. Website lama tetap di direktori induk, di luar bot.
- Dependensi inti ditambah `duck-ai` untuk command AI. Tidak ada fitur downloader/sticker/game/RPG, command registrasi, premium/ban, atau reset limit terjadwal.
- Instalasi sebelumnya terhalang DNS registry (`EAI_AGAIN`). Pairing/QR dan pengiriman WhatsApp nyata perlu akses jaringan dan dependensi terpasang. Tes memakai socket/transport serta driver DB yang diinjeksi; tidak menggantikan uji Baileys/lowdb nyata. Status pemeriksaan terbaru dilaporkan saat penyerahan.
- Cache ESM versi plugin lama bertahan sampai proses direstart. List menampilkan maksimal 10 baris; kategori lain tetap bisa dipanggil lewat teks. Auth multi-file ditujukan untuk starter lokal.

Jangan commit konfigurasi pribadi, sesi, database, atau token. Data runtime diabaikan Git. Aturan ignore untuk berkas `.env` lama tetap dipertahankan agar tidak terunggah tanpa sengaja; berkas tersebut tidak dipakai bot.

Progres 30 November 2026: nomor owner/bot kini diatur langsung melalui `config.js`, pemuatan `.env` dan penerusan environment nomor pada Compose dihapus, dan command identitas serta pengelolaan owner sudah didokumentasikan. Pemeriksaan sintaks 21 file dan 34 tes regresi lulus. Instalasi dependensi dicoba ulang, tetapi masih gagal pada DNS registry npm (`EAI_AGAIN`); pairing dan pengiriman WhatsApp nyata belum diverifikasi.
