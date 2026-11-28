# Elaina — Wandering Witch

Landing page fan-made Elaina, dengan HTML, CSS, dan JavaScript tanpa dependensi.

## Menjalankan

Buka `index.html` langsung di browser, atau jalankan server lokal:

```sh
python3 -m http.server 3000
```

Lalu buka http://localhost:3000.

Fitur: layout responsif, navigasi mobile, favorit lokal, tab catatan perjalanan dengan navigasi keyboard, dan galeri dengan dialog gambar. Font Google membutuhkan koneksi internet; font sistem menjadi cadangan.

## Hosting VPS dengan Quick Tunnel

Jalankan dari terminal VPS di luar sandbox Codex:

```sh
nohup bash host.sh > hosting.log 2>&1 &
```

Lihat alamat publik dengan `tail -f hosting.log`. Cloudflare membuat subdomain HTTPS acak `trycloudflare.com` yang berlaku selama proses berjalan dan bisa berubah setelah tunnel dijalankan ulang. Ini bukan domain permanen dan proses tidak otomatis berjalan setelah reboot VPS. Untuk menjalankan di port lain, gunakan `ELAINA_PORT=3001 bash host.sh`.

Skrip mengunduh cloudflared jika belum tersedia, menjalankan server hanya di loopback, dan memublikasikan salinan tiga berkas website di `.hosting/site`. Folder proyek, konfigurasi tersembunyi, dan log tidak ikut disajikan. Detail server berada di `.hosting/server.log`.

## Sumber visual

Visual dimuat langsung dari situs resmi https://majotabi.jp/ dan membutuhkan internet. Sumber: `/images/top-main/1/chara-a.png`, `/images/top-main/1/chara-b.png`, dan `/assets/story/4_1.jpg`. Galeri menampilkan gambar yang diklik di dialog.

Pembuatan ilustrasi melalui tool imagegen bawaan telah dicoba tetapi layanan menolak permintaan (403: image generation is not enabled). Tidak ada gambar AI yang dihasilkan. Prompt yang dicoba: Elaina berambut perak, mata ungu, topi penyihir hitam, membawa sapu, kota fantasi Eropa, pegunungan dan awan lavender, ilustrasi anime lembut, komposisi potret, tanpa teks atau logo.

Situs penggemar tidak resmi. Hak karakter dan karya asli tetap milik pemiliknya. Kutipan penutup merupakan tulisan terinspirasi semangat karakter, bukan kutipan resmi anime.
