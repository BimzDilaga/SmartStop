# Integrasi setelah migrasi Laravel Blade

## Kontrak saat ini

Tampilan dirender Blade, interaksi memakai JavaScript native. Tidak ada React/Express/SPA. Controller API dan tabel MySQL tim dipertahankan. Migrasi frontend tidak menjalankan migrasi atau seeder pada database tim.

`app/Services/TransitViewData.php` memasok data publik. `SMARTSTOP_DATA_MODE=demo` memakai `resources/data/transit.json`; `live` membaca `rute`, `rute_halte`, `halte`, `tarif`, `kendaraan`, `perjalanan`. Beranda dan peta memakai snapshot `/status-armada` setiap 15 detik pada tab aktif. Visual adalah skema urutan halte, bukan GPS.

Mode live menghitung jumlah penumpang dari tiket berstatus boarded. ETA tetap kosong hingga ada sumber estimasi. Posisi mengikuti `last_stop_id`, tidak bergerak simulasi. Migrasi reported_at menambahkan waktu laporan halte. Laporan pertama mengisinya, perubahan halte memperbaruinya, dan pengiriman ulang halte yang sama mempertahankan waktu awal.

## Integrasi yang terpasang

| Tampilan | Sumber / aksi |
| --- | --- |
| Publik | `TransitViewData`; `GET /status-armada` |
| Login/registrasi/OTP/pemulihan | POST web `/akun/{action}` → `Api/AuthController` yang sama |
| Dashboard admin | `/api/admin/dashboard` |
| Halte/rute/bus/jadwal/akun/informasi | `/api/admin/{halte,rute,kendaraan,jadwal,akun,informasi}` CRUD |
| Tarif | `/api/admin/tarif`, PUT `/{category}` |
| Masukan admin | `/api/admin/masukan`, PUT `/{id}/status` atau `/{id}/tanggapan` |
| Verifikasi admin | `/api/admin/verifikasi`, GET `/{id}/dokumen`, PUT `/{id}/review` atau `/{id}/revoke` |
| Pengajuan pendidikan | GET/POST `/api/penumpang/verifikasi`, multipart `document` |
| Kotak masuk | `/api/penumpang/inbox`, PUT `/{id}/dibaca` atau `/dibaca-semua` |
| Lapor | GET/POST `/api/layanan/masukan` |
| Supir | GET `/api/sopir/jadwal`, `/jadwal/{id}`, `/perjalanan` |
| Mulai/tiba/selesai | POST `/api/sopir/perjalanan/mulai`, PUT `/{id}/halte` atau `/{id}/selesai` |

Web dan API berbagi cookie HTTP-only `smartstop_session`. Guard Blade memeriksa sesi aktif/peran. Form web memakai CSRF; fetch same-origin memakai cookie/header CSRF, mutasi API tetap dijaga origin backend. Respons tetap `{data: ...}` / `{message: ...}`. UI menunggu konfirmasi server sebelum menyatakan berhasil.

`/demo/admin` terpisah dari `/admin`, mati default dan ditolak pada production. Data demo tidak dimutasi lewat API. Dokumen pendidikan tidak disalin ke aset publik/localStorage; hanya endpoint admin berotorisasi yang menyediakan file. Penyimpanan dokumen saat ini mengikuti backend tim; object storage/retensi tetap tanggung jawab backend.

## Kontrak tiket operasional

Mode live menampilkan formulir dan riwayat di /tiket setelah penumpang login. Satu pesanan memuat satu hingga lima tiket. Pembayaran dilakukan tunai per tiket ketika naik.

| Metode dan URL | Input atau hasil |
| --- | --- |
| GET /api/layanan/jadwal dan /api/layanan/koridor | ID jadwal, hari WIB, armada, ID rute dan urutan ID halte. |
| POST /api/penumpang/kode-pendamping | Akun teman membuat kode sekali pakai yang berlaku 15 menit. Bagikan hanya kepada pemesan. |
| POST /api/penumpang/pesanan | Kirim request_key (UUID), schedule_id, service_date (YYYY-MM-DD), origin_id, destination_id, dan companions (maksimal empat objek berisi name dan code opsional). Respons data memuat total rupiah dan tickets. |
| GET /api/penumpang/pesanan | Hingga 100 pesanan terbaru milik pemesan, lengkap dengan kode, harga, kategori, status perjalanan dan pembayaran per tiket. |
| POST /api/sopir/perjalanan/{id}/tiket | Kirim code dan confirm_cash=false untuk melihat nama dan nominal. Setelah menerima tunai, kirim confirm_cash=true untuk mencatat pembayaran dan naik dalam satu transaksi. |
| PUT /api/sopir/perjalanan/{id}/halte | Kirim stop_id. Respons data berisi last_stop_id, reported_at, passengers dan capacity. Pengiriman berulang aman. |
| GET /status-armada dan /api/penumpang/bus | Menampilkan posisi terakhir, waktu laporan, kapasitas dan jumlah yang sudah naik. ETA kosong saat belum ada prediksi. |

Untuk mencoba ulang pemesanan setelah gangguan jaringan, kirim isi dan request_key yang sama. Respons mengembalikan pesanan asli. Perubahan isi dengan kunci yang sama menghasilkan 409. Ketersediaan kursi diperiksa per segmen dan keberangkatan dalam transaksi database. Pesanan sebelum keberangkatan terikat pada jadwal dan tanggal, lalu menerima trip_id ketika supir memulai perjalanan.

Tarif pemesan dan teman dengan kode pendamping berasal dari verifikasi pendidikan aktif masing-masing akun. Teman yang hanya dicatat namanya dikenai tarif umum. Server menyimpan tarif saat memesan. Saat supir mengonfirmasi uang diterima, status berubah dari reserved/pending menjadi boarded/paid. Saat tujuan tercapai, status menjadi completed/paid. Jika asal sudah dilewati sebelum naik, tiket menjadi expired/void. Jika supir melompati beberapa halte, server memproses tujuan yang turut terlewati.

## Menyiapkan lingkungan tim

1. Dari root Laravel jalankan php scripts/setup-laravel.php, composer install, npm ci, dan npm run build.
2. Siapkan MySQL, isi DB_* dalam .env lokal, tinjau php artisan migrate --pretend, kemudian jalankan php artisan migrate pada database tujuan. SMARTSTOP_DATA_MODE=live mengaktifkan alur operasional di Blade.
3. Pada database uji kosong jalankan php artisan db:seed --class=TransitTestSeeder. Seeder lokal menyediakan tiga halte termasuk Jompo, satu rute, bus 30 kursi, tarif, penugasan supir uji dan jadwal harian. Password akun fixture diacak. Untuk uji manual gunakan akun supir milik tim yang ditetapkan admin pada jadwal. Gunakan data dan penugasan operator untuk produksi.
4. Untuk email sungguhan atur OTP_MODE=email, MAIL_MAILER=smtp, MAIL_HOST, MAIL_PORT, MAIL_SCHEME, MAIL_USERNAME, MAIL_PASSWORD dan MAIL_FROM_ADDRESS menurut penyedia SMTP. Setelah mengubah konfigurasi lokal jalankan php artisan config:clear. Pengujian lokal menggunakan penerima SMTP di loopback dan memverifikasi kode yang diterima.
5. Simpan APP_KEY secara privat dan pertahankan saat deploy. Dokumen baru dienkripsi memakai kunci aplikasi sebelum disimpan di database. Endpoint unduhan admin juga mendukung dokumen lama. Batasi akses ke backup database dan kunci.
6. Admin mengisi daftar fasilitas, URL HTTPS foto, dan koordinat di modul halte. Tandai verifikasi setelah operator memeriksa data lapangan. Halaman infrastruktur membaca hasilnya dari /api/halte.

## Uji penerimaan

Jalankan php artisan test, npm test, dan npm run build. PassengerLifecycleTest memeriksa pemesanan ulang, tarif individual, verifikasi admin, dokumen privat, pembayaran tunai, serta laporan Jompo. Tes default memakai SQLite in-memory. Untuk tes kasus tersebut pada database MySQL terisolasi bernama smartstop_backend_test, gunakan konfigurasi PHPUnit lokal yang mengarah ke .env database uji dan jalankan hanya tests/Feature/PassengerLifecycleTest.php setelah migrasi.

Dari 26 tiket yang telah dikonfirmasi naik, empat bertujuan Jompo. Laporan Jompo pertama menghasilkan 22 dan laporan kedua tetap 22. Jalankan `php tests/Integration/last-seat.php` pada database uji MySQL tersebut. Uji kursi terakhir memakai dua koneksi database yang mengirim reservasi pada saat bersamaan. Hasil yang diharapkan satu tiket tersimpan dan satu respons 409.
