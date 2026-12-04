# SmartStop — Laravel Blade

Website penumpang, panel admin, dan dashboard supir menggunakan **Laravel 12, PHP, Blade, CSS, dan JavaScript native**. React, React Router, server Express, serta entry SPA telah dihapus. Vite hanya membangun CSS/JS Laravel; website dibuka pada server Laravel, bukan port Vite.

## Menjalankan setelah clone atau pull

Butuh PHP 8.2+, Composer, dan Node.js yang memenuhi versi Vite di lockfile. Aktifkan ekstensi PHP `pdo_mysql`, `pdo_sqlite` (test), `mbstring`, `openssl`, `fileinfo`, dan `zip`. Dari root SmartStop:

```bash
php scripts/setup-laravel.php
composer install
npm ci
npm run build
php artisan serve --host=127.0.0.1 --port=8000
```

Buka **http://127.0.0.1:8000**. Halaman pertama beranda publik; login di kanan atas. `setup:local` membuat folder runtime dan `.env` jika belum ada, lalu melengkapi `APP_KEY`/`OTP_SECRET` yang kosong. Konfigurasi yang sudah terisi dipertahankan; tidak ada migrasi/seed otomatis. Jangan push `.env` pribadi.

File `.env.local` lama yang seluruh variabelnya berawalan `VITE_` diarsipkan di folder yang sama sebagai `.env.react-legacy` (tetap diabaikan Git), agar tidak menimpa pembacaan `.env` oleh server Laravel. File `.env.local` yang memuat konfigurasi lain dipertahankan dan perlu diperiksa pemiliknya.

Saat mengedit CSS/JS, jalankan `npm run dev` pada terminal kedua, tetap buka port Laravel 8000. Untuk demo tanpa Vite aktif, hentikan Vite lalu `npm run build`. Build yang berhasil otomatis membersihkan penanda `public/hot` supaya Laravel memakai aset hasil build meskipun server Vite sebelumnya terhenti mendadak.

## Halaman

| Alamat | Fungsi |
| --- | --- |
| `/` atau `/jadwal` | Beranda, rencana rute, ringkasan dan progres bus |
| `/peta-halte` | Skema halte, posisi bus, pantauan armada, lanjut pemesanan |
| `/koridor`, `/infrastruktur` | Katalog koridor dan fasilitas halte |
| `/tiket`, `/pembayaran`, `/struk` | Pemesanan dan riwayat tiket tunai pada mode live, pratinjau pembayaran pada mode demo |
| `/masuk`, `/daftar`, `/verifikasi-email` | Login penumpang, registrasi dan OTP |
| `/profil`, `/verifikasi-pendidikan`, `/inbox` | Akun, pengajuan pendidikan, notifikasi |
| `/lapor` | Kritik/saran dan tanggapan |
| `/admin/masuk`, `/admin` | Login dan dashboard admin |
| `/supir/masuk`, `/supir` | Login dan penugasan supir |

Admin mengelola akun, verifikasi pendidikan, halte, rute, kendaraan, jadwal, tarif, informasi, serta masukan melalui API Laravel tim. Admin/supir memerlukan sesi dengan peran yang sesuai; kategori pelajar tidak memberi akses admin.

## Data contoh dan MySQL

Konfigurasi awal memakai `SMARTSTOP_DATA_MODE=live`. Untuk memeriksa desain tanpa database, gunakan `SMARTSTOP_DATA_MODE=demo`. Rute, posisi bus, penumpang, dan ETA publik ditandai simulasi. Login, panel admin asli, dokumen, inbox, laporan, dan dashboard supir tetap memerlukan backend/database.

Untuk pratinjau admin tanpa akun, set `SMARTSTOP_DEMO_ADMIN=true` pada `.env` lokal dan buka `/demo/admin`. Perubahan hanya di memori halaman, hilang saat reload. Demo ditolak pada production dan tidak membuka API admin.

Tim backend mengisi `DB_*` masing-masing lalu meninjau dan menjalankan `php artisan migrate` serta `php artisan smartstop:create-admin` pada database miliknya. Set `SMARTSTOP_DATA_MODE=live` untuk membaca halte/rute aktif, tarif, dan perjalanan supir dari MySQL. Data kosong/gagal tidak diganti bus contoh. Atur `OTP_MODE` dan `MAIL_*` untuk email tim. Registrasi mengikuti backend sekarang: umum → verifikasi email → ajukan pendidikan → diperiksa admin.

Di mode live, penumpang memesan tiket untuk jadwal dan tanggal tertentu. Pembayaran online menggunakan Midtrans Snap Redirect, dengan status diperiksa lewat notifikasi atau API status. Supir mencatat pembayaran tunai ketika mengonfirmasi naik pada tiket cash. Tiket online hanya bisa naik setelah terverifikasi lunas. Laporan tiba menyelesaikan tiket sesuai tujuan dan memperbarui okupansi. Lihat [panduan integrasi](docs/FRONTEND_API.md).

## Struktur dan pemeriksaan

`routes/web.php` → `app/Http/Controllers/Web` → `resources/views`. Interaksi di `resources/js/modules`, gaya di `resources/css`, aset di `public/images`. API/migrasi tim tetap di `routes/api.php`, `app/Http/Controllers/Api`, `database/migrations`.

```bash
php artisan test
npm test
npm run build
```

PHPUnit memaksa SQLite `:memory:` dan sesi `array`, sehingga tidak memigrasi atau mengosongkan MySQL tim. Setelah pull dependensi, jalankan `php scripts/setup-laravel.php`, `composer install`, `npm ci`, `npm run build`. `vendor`, `node_modules`, `.env`, build, runtime tidak dikirim lewat Git; lockfile dan `.env.example` disertakan.
