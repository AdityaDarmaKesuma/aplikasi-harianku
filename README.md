# Harianku

Aplikasi web untuk menyusun jadwal harian, lengkap dengan pengingat dan nada. Tanpa akun, tanpa database: semua jadwal tersimpan di perangkatmu sendiri.

**Coba langsung:** [harianku.adityadarma.site](https://harianku.adityadarma.site) · **[Unduh APK Android](https://harianku.adityadarma.site/download/)** · **[Panduan memakai](docs/panduan.md)**

![Tampilan Harianku saat subuh, pagi, senja, dan malam](docs/tampilan.jpg)

## Fitur

- Jadwal sekali, setiap hari, atau hari tertentu, dengan catatan
- Pengingat tepat waktu sampai 30 menit sebelumnya, bisa ditandai selesai atau ditunda 10 menit
- Kategori dengan nama dan warna sendiri
- 12 pilihan nada yang bisa berulang 1, 3, 5, 10 kali, atau sampai dimatikan
- Pemandangan gunung dan sawah yang berubah mengikuti jam, tema terang dan gelap
- Bisa dibuka tanpa internet setelah kunjungan pertama
- Backup dan pemulihan jadwal lewat file
- Versi Android bisa diperbarui dari dalam aplikasi, sebagian besar tanpa memasang APK lagi

> **Penting:** di versi web, pengingat hanya berbunyi selama halamannya terbuka. Browser tidak mengizinkan halaman yang sudah ditutup membunyikan alarm sendiri.

## Pasang versi web di HP Android

Supaya pengingat tetap berbunyi saat aplikasinya ditutup, pakai [versi APK](#versi-android-apk).

1. Buka alamat aplikasinya di Chrome.
2. Tekan menu titik tiga di kanan atas, lalu pilih **Tambahkan ke layar utama** atau **Instal aplikasi**.
3. Buka Harianku dari layar utama.
4. Masuk ke **Pengaturan**, tekan **Aktifkan notifikasi**, lalu pilih **Izinkan**.
5. Tekan **Tes notifikasi** untuk memastikan notifikasi dan nadanya muncul.

Kalau notifikasinya tidak muncul, buka pengaturan situs di Chrome dan pastikan izin notifikasinya aktif.

## Jalankan di komputer

Yang dibutuhkan: [Node.js](https://nodejs.org) versi 20 atau lebih baru, dan [Git](https://git-scm.com).

1. Unduh proyeknya:

   ```bash
   git clone https://github.com/AdityaDarmaKesuma/aplikasi-harianku.git
   cd aplikasi-harianku
   ```

2. Jalankan:

   ```bash
   node dev-server.mjs
   ```

3. Buka `http://localhost:5178` di browser. Tekan **Ctrl + C** di terminal untuk berhenti.

Tidak ada paket yang perlu diinstal. Jangan membuka `index.html` dengan klik dua kali, karena aplikasinya harus dibuka lewat alamat `localhost`.

Kalau muncul `EADDRINUSE`, port 5178 sedang dipakai. Pakai port lain, misalnya `node dev-server.mjs 5200`.

## Pasang di Vercel

1. Fork repo ini ke akun GitHub-mu.
2. Masuk ke [vercel.com](https://vercel.com) dengan akun GitHub, lalu pilih **Add New → Project**.
3. Pilih repo hasil fork, lalu tekan **Import**.
4. Biarkan semua setelannya, lalu tekan **Deploy**. Setelannya sudah diatur di `vercel.json`.

Setelah itu, setiap perubahan yang di-push ke branch `main` akan terpasang otomatis.

### Memakai domain sendiri

1. Di Vercel, buka proyeknya, lalu **Settings → Domains**, dan tambahkan domainmu.
2. Vercel menampilkan data DNS yang harus dipasang, biasanya **A** untuk domain utama dan **CNAME** untuk subdomain.
3. Masukkan data itu di pengaturan DNS tempat kamu membeli domain. Salin persis seperti yang ditampilkan Vercel.
4. Tunggu sampai statusnya valid. Biasanya beberapa menit, kadang sampai 24 jam atau lebih.

## Versi Android (APK)

Di versi APK, pengingat dititipkan ke alarm Android, jadi tetap berbunyi saat aplikasinya ditutup, layar terkunci, atau HP dinyalakan ulang. Tampilan dan kodenya sama dengan versi web.

**[Unduh APK](https://harianku.adityadarma.site/download/)** · **[Tutorial pemasangan](docs/pasang-android.md)**, termasuk pengaturan khusus Xiaomi, Oppo, dan Vivo · **[Cara memperbarui](docs/panduan.md#memperbarui-aplikasi)**

Nada mengikuti volume notifikasi HP dan tidak berbunyi saat mode senyap.

APK dibuat dan diuji oleh GitHub Actions (`.github/workflows/apk.yml`). APK percobaan memakai ID dan kunci sendiri (`android/app/uji.keystore`, sengaja dibagikan), jadi terpasang terpisah dari versi resmi.

### Menerbitkan versi resmi

1. Sekali saja: jalankan `node tools/buat-kunci.mjs`, lalu isi secret `KUNCI_APK` dan `SANDI_KUNCI` di **Settings → Secrets and variables → Actions**. Simpan file kunci dan sandinya di lebih dari satu tempat, dan jangan pernah memasukkannya ke repo. Kalau hilang, pembaruan tidak bisa dipasang di HP pengguna.
2. Sebelum rilis: push ke branch `versi-resmi` untuk gladi. Prosesnya sama, tetapi memakai kunci sekali pakai dan tidak diterbitkan.
3. Setiap rilis: samakan nomor di `package.json`, lalu buat tag versi, misalnya `git tag v1.0.0` lalu `git push origin v1.0.0`. GitHub Actions (`.github/workflows/resmi.yml`) membuat, menguji, lalu menerbitkan APK dan paket halamannya.

Aplikasi yang sudah terpasang memperbarui halamannya sendiri dari paket itu (`tampilan.zip`), selama bagian Android-nya tidak berubah. Kalau isi `android/`, `patches/`, `capacitor.config.json`, atau pustakanya berubah, pengguna diarahkan mengunduh APK. Ini ditentukan otomatis oleh `tools/buat-pembaruan.mjs`. Paketnya ditandatangani dengan kunci APK, dan halaman yang gagal dibuka dikembalikan ke versi sebelumnya.

Kalau nada di `www/js/sound.js` diubah, jalankan `node tools/buat-nada.mjs` untuk memperbarui file suaranya.

## Data dan privasi

Jadwal disimpan di `localStorage` browser dan tidak dikirim ke mana pun. Akibatnya:

- Versi APK memeriksa nomor versi terbaru di GitHub, paling sering tiap 1 jam atau saat kamu menekan **Cek pembaruan**, lalu mengunduh pembaruan halamannya kalau ada. Jadwalmu tidak ikut dikirim.
- Jadwal tidak tersinkron antar perangkat atau antar browser.
- Jadwal hilang kalau data browser dihapus. Unduh backup lewat **Pengaturan → Unduh backup**, lalu pulihkan di perangkat lain dengan **Pulihkan backup**.

## Struktur proyek

| File | Isi |
|---|---|
| `www/index.html` | Kerangka halaman dan formulir |
| `www/style.css` | Warna dan tampilan |
| `www/js/app.js` | Halaman, tombol, dan alur aplikasi |
| `www/js/schedule.js` | Perhitungan tanggal, pengulangan, dan pengingat |
| `www/js/categories.js` | Kategori jadwal dan warnanya |
| `www/js/store.js` | Penyimpanan, backup, dan pemulihan |
| `www/js/reminders.js` | Notifikasi dan penundaan |
| `www/js/native.js` | Penghubung ke alarm Android, hanya dipakai di APK |
| `www/js/update.js` | Pemberitahuan versi baru, hanya dipakai di APK |
| `www/js/sound.js` | Nada pengingat |
| `www/js/sky.js`, `www/js/icons.js` | Warna langit dan ikon kegiatan |
| `www/sw.js` | Mode offline dan klik notifikasi |
| `android/` | Proyek Android |
| `tests/android.mjs` | Uji pengingat di emulator Android |
| `www/download/` | Halaman unduhan APK |
| `tools/buat-pembaruan.mjs` | Pembuat paket pembaruan halaman |
| `tools/buat-kunci.mjs` | Pembuat kunci tanda tangan APK resmi |

Jalankan tes dengan `npm test`.
