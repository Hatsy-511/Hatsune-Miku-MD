# RYO YAMADA MD

Core WhatsApp multi-device + menu saja. Node.js >=20, ESM.

```sh
npm install
node index.js
```

Edit `config.js`: isi `owners`/`rowners` dengan nomor internasional milik Anda (string digit, tanpa +). Login default pairing; kosongkan nomor agar diminta lewat terminal atau isi `login.phoneNumber`. Kode custom opsional tepat 8 karakter huruf/angka. Pilih `login.method: 'qr'` atau jalankan `node index.js --qr` untuk QR. Tidak ada nomor/token bawaan. Konfigurasi tidak memakai `.env`.

Sesi di `sessions/`, DB di `database.json`, disimpan berkala dan saat berhenti. Satu proses per folder sesi. `.setmenu 1|2|3` khusus owner menyimpan gaya menu per akun bot. `.menu`, `.menu <tag>`, `.menu all`. `config.public: false` berarti hanya owner dari akun terpisah; pesan bot sendiri selalu diabaikan.

Plugin adalah kode lokal tepercaya. Tambahkan satu `.js` per fitur dengan default export handler; kategori menu mengikuti `handler.tags`. Loader memantau tambah/ubah/hapus tanpa restart. Plugin rusak dinonaktifkan tanpa menjatuhkan bot. Perubahan helper/config memerlukan restart. Template dinonaktifkan.

## Asumsi dan batas verifikasi

- `./ref` tidak tersedia. Tidak ada `ref/main.js` dibaca/disalin. `media/ryo.jpg` dan `media/tes.mp3` belum dapat disalin; tersedia fallback teks. Taruh media asli pada nama tersebut saat tersedia. Audio tidak dikirim otomatis.
- Website lama dipertahankan; README lamanya menjadi `README.website.md`.
- `.git` bawaan lingkungan read-only dan bukan repo valid. Commit tahap disimpan di `.ryo-git`; lihat melalui `git --git-dir=.ryo-git --work-tree=. log`. Author RYO Builder adalah identitas otomasi lokal.
- Hanya delapan dependensi yang diminta. Menggunakan upstream `baileys@7.0.0-rc14`, bukan fork AIRich.
- UI tombol/thumbnail perlu diuji di WhatsApp. `menuLink` kosong berarti tanpa tautan promosi.
- Tidak ada AI, downloader, sticker, game, RPG, registrasi, pengaturan premium/ban, atau reset limit terjadwal. Flag/skema disediakan untuk plugin berikutnya. Limit dikembalikan jika handler gagal; XP hanya bertambah setelah sukses.
- Penyimpanan auth multi-file untuk starter lokal, bukan deployment skala besar.

```sh
npm run check
npm test
```

Jangan commit nomor/token pribadi. `ref`, sesi, database, tmp, `.env`, dan node_modules diabaikan Git.
