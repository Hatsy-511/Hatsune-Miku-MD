# RYO YAMADA MD

Core WhatsApp multi-device + menu saja. Node.js >=20, ESM.

```sh
npm install
node index.js
```

Edit `config.js`: isi `owners`/`rowners` dengan nomor internasional milik Anda (string digit, tanpa +). Login default pairing; kosongkan nomor agar diminta lewat terminal atau isi `login.phoneNumber`. Kode custom opsional tepat 8 karakter huruf/angka. Pilih `login.method: 'qr'` atau jalankan `node index.js --qr` untuk QR. Tidak ada nomor/token bawaan. Konfigurasi tidak memakai `.env`.

Sesi di `sessions/`, DB di `database.json`, disimpan berkala dan saat berhenti. Satu proses per folder sesi. `.setmenu 1|2|3` khusus owner menyimpan gaya menu per akun bot. `.menu`, `.menu <tag>`, `.menu all`. `config.public: false` berarti hanya owner dari akun terpisah; pesan bot sendiri selalu diabaikan.

Plugin adalah kode lokal tepercaya. Tambahkan satu `.js` per fitur dengan default export handler; kategori menu mengikuti `handler.tags`. Loader memantau tambah/ubah/hapus tanpa restart. Plugin rusak dinonaktifkan tanpa menjatuhkan bot. Perubahan helper/config memerlukan restart. Template dinonaktifkan.

Kontrak plugin: `handler(m, ctx)` dengan `help[]`, `tags[]`, `command` (string/RegExp/array), opsional `customPrefix`, hook `all`/`before`, serta flag `owner`, `rowner`, `mods`, `premium`, `group`, `private`, `admin`, `botAdmin`, `limit`, `register`, `disabled`. `before` yang mengembalikan true melewati plugin itu. `limit: true` berbiaya 1; angka berarti biaya custom. Owner/premium bebas biaya. Ban diblokir diam-diam; mute grup tetap mengizinkan owner/admin. `rowners` berbeda dari owner biasa. LID tanpa pemetaan PN tidak dianggap sebagai nomor owner secara spekulatif.

Prefix dapat berupa `'.'`, `['.', '!']`, `/^[.!]/`, atau `''`. Teks perintah tetap ASCII agar bisa disalin; small caps dipakai untuk judul/label. `menu` memuat kategori dari tags, bukan folder kosong. Gaya 1: quick reply; gaya 2: preview gambar besar; gaya 3: list (maksimal 10 baris, kategori lain tetap ada pada teks). Semua template `dmenut/dmenub/dmenuf/cmenut/cmenub/cmenuf/categoryLine` dan link/footer ada di config. Tanpa ref, tampilan persis bot lama tidak bisa dibandingkan.

## Asumsi dan batas verifikasi

- `./ref` tidak tersedia. Tidak ada `ref/main.js` dibaca/disalin. `media/ryo.jpg` dan `media/tes.mp3` belum dapat disalin; tersedia fallback teks. Taruh media asli pada nama tersebut saat tersedia. Audio tidak dikirim otomatis.
- Website lama dipertahankan; README lamanya menjadi `README.website.md`.
- `.git` bawaan lingkungan read-only dan bukan repo valid. Commit tahap disimpan di `.ryo-git`; lihat melalui `git --git-dir=.ryo-git --work-tree=. log`. Author RYO Builder adalah identitas otomasi lokal.
- Hanya delapan dependensi yang diminta. Menggunakan upstream `baileys@7.0.0-rc14`, bukan fork AIRich.
- UI tombol/thumbnail perlu diuji di WhatsApp. `menuLink` kosong berarti tanpa tautan promosi.
- Tidak ada AI, downloader, sticker, game, RPG, registrasi, pengaturan premium/ban, atau reset limit terjadwal. Flag/skema disediakan untuk plugin berikutnya. Limit dikembalikan jika handler gagal; XP hanya bertambah setelah sukses.
- Penyimpanan auth multi-file untuk starter lokal, bukan deployment skala besar.
- `npm install` telah dicoba tetapi DNS registry gagal (`EAI_AGAIN`). `node index.js` berhenti dengan pesan dependensi belum tersedia (kode 78), jadi pairing/QR dan pengiriman WhatsApp nyata belum terverifikasi. Tes lokal memakai socket/transport dan driver DB tiruan; tes tersebut tidak menggantikan instalasi lowdb/Baileys nyata.
- `scripts/` dan `test/` adalah tooling pemeriksaan tanpa dependensi tambahan. Poll plugin hanya mengimpor ulang file yang berubah; cache modul ESM lama bertahan sampai restart proses.

```sh
npm run check
npm test
```

Jangan commit nomor/token pribadi. `ref`, sesi, database, tmp, `.env`, dan node_modules diabaikan Git.
