# HATSUNE MIKU MD

Core WhatsApp multi-device dan sistem menu, Node.js >=20, ESM. Entry point hanya `index.js`; pengaturan yang sering diedit tetap di `config.js`.

```text
hatsune-miku-md/
├── index.js
├── config.js
├── package.json
├── README.md
├── .gitignore
└── src/
    ├── core/       main.js, handler.js
    ├── lib/        simple.js, database.js, MessageBuilder.js, levelling.js, print.js, store.js
    ├── plugins/    27 kategori; hanya menu, setmenu, dan template disabled yang berisi kode
    ├── assets/
    │   └── media/  ryo.jpg dan tes.mp3 bila referensinya tersedia
    ├── data/       database.json, sessions/, tmp/ (diabaikan Git)
    ├── scripts/    pemeriksa sintaks dan runner tes
    └── test/       tes core, loader, menu, dan relokasi path
```

Dari root proyek `hatsune-miku-md/`:

```sh
npm install
node index.js
# alternatif: npm start
npm run check
npm test
```

Edit `config.js`: isi `owners`/`rowners` dengan nomor internasional milik Anda (string digit, tanpa +). Login default pairing; nomor kosong diminta lewat terminal atau isi `login.phoneNumber`. Kode custom opsional tepat 8 karakter huruf/angka. Untuk QR gunakan `login.method: 'qr'` atau `node index.js --qr`. Tidak ada nomor/token bawaan dan tidak memakai .env. Banner, judul menu, dan watermark/footer memakai HATSUNE MIKU MD.

Plugin dan data dicari berdasarkan lokasi file proyek, bukan current working directory. Sesi di `src/data/sessions/`, DB di `src/data/database.json`, dan berkas sementara di `src/data/tmp/`. DB disimpan berkala dan saat berhenti. Hanya satu proses boleh memakai satu folder sesi. Pada upgrade di tempat, data legacy di root (`database.json`, `sessions/`, `tmp/`) dipindahkan otomatis saat startup jika tujuan belum ada. Jika sumber dan tujuan sama-sama ada, startup dihentikan dengan pesan konflik agar tidak menimpa data.

Perilaku command tetap: `.menu`, `.menu <tag>`, `.menu all`, dan `.setmenu 1|2|3` khusus owner. Gaya tersimpan per akun bot dan dimuat kembali setelah restart: 1 tombol, 2 preview thumbnail besar, 3 list kategori. Media/tombol gagal memakai fallback teks. Template tampilan, `menuLink`, dan `menuFooter` ada di config; tidak ada tautan promosi bawaan. Nama aset `ryo.jpg` dipertahankan untuk kompatibilitas. Path gambar/audio sekarang `src/assets/media/`. Audio tidak dikirim otomatis.

Plugin lokal tepercaya: satu file .js per fitur di `src/plugins/`, default export `handler(m, ctx)`, metadata `help[]`, `tags[]`, `command` (string/RegExp/array), opsional `customPrefix`, hook `all`/`before`, dan flag `owner`, `rowner`, `mods`, `premium`, `group`, `private`, `admin`, `botAdmin`, `limit`, `register`, `disabled`. Loader mendeteksi tambah/ubah/hapus tanpa restart; plugin rusak dinonaktifkan sendiri. Kategori menu berasal dari tags plugin aktif. Perubahan config/helper memerlukan restart.

Prefix tetap mendukung string, array, regex, atau string kosong. Mode self hanya mengizinkan owner dari akun terpisah; pesan bot sendiri selalu diabaikan. Ban diblokir diam-diam, mute grup mengizinkan owner/admin, LID hanya diberi hak owner jika pemetaannya diketahui. `limit: true` berbiaya 1; angka berarti biaya custom. Owner/premium bebas biaya; biaya dikembalikan bila handler gagal dan XP hanya bertambah setelah sukses. Teks perintah tetap ASCII agar bisa disalin; small caps digunakan untuk judul/label.

Catatan lingkungan dan batas verifikasi:
- Referensi tidak ada saat pengerjaan. Lokasi referensi di luar proyek adalah `../ref/`; tidak ada aturan ignore ref di proyek ini. Media asli belum tersedia, sehingga tidak dibuat berkas gambar/audio palsu.
- Website lama dan README website dipertahankan di direktori induk, di luar proyek bot.
- Riwayat commit dipertahankan dalam `.git/` normal di root proyek; gunakan perintah Git biasa.
- Dependensi tetap delapan paket semula; tidak ada tambahan atau perubahan fitur.
- Instalasi sebelumnya terhalang DNS registry (`EAI_AGAIN`). Pairing/QR serta rendering WhatsApp nyata memerlukan instalasi dependensi dan akses jaringan. Tes socket/transport serta wrapper database memakai dependency injection dan tidak menggantikan uji Baileys/lowdb nyata.
- Tidak ada AI, downloader, sticker, game, RPG, registrasi, command premium/ban, atau reset limit terjadwal. Flag dan skema disediakan untuk pengembangan berikutnya. Auth multi-file adalah penyimpanan starter lokal.
- Cache ESM versi plugin lama bertahan sampai proses direstart. List menampilkan maksimal 10 baris; kategori lain tetap bisa dipanggil lewat teks menu.

Jangan commit nomor/token pribadi. Seluruh `src/data/`, node_modules, dan .env diabaikan Git.
