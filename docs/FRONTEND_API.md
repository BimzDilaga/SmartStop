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

Mode live menampilkan formulir dan riwayat di /tiket setelah penumpang login. Satu pesanan memuat satu hingga lima tiket. Pembayaran dapat memakai tunai per tiket ketika naik atau Midtrans yang dikonfigurasi backend.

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

1. Dari root Laravel jalankan `php scripts/setup-laravel.php`, `composer install`, `npm ci`, dan `npm run build`.
2. Siapkan MySQL, isi `DB_*` dalam `.env` lokal, tinjau `php artisan migrate --pretend`, kemudian jalankan `php artisan migrate` pada database tujuan. `SMARTSTOP_DATA_MODE=live` mengaktifkan alur operasional di Blade.
3. Pada database uji kosong jalankan `php artisan db:seed --class=TransitTestSeeder`. Seeder lokal menyediakan tiga halte termasuk Jompo, satu rute, bus 30 kursi, tarif, penugasan supir uji dan jadwal harian. Password akun fixture diacak. Untuk uji manual gunakan akun supir milik tim yang ditetapkan admin pada jadwal. Gunakan data dan penugasan operator untuk produksi.
4. Untuk email sungguhan atur `OTP_MODE=email`, `MAIL_MAILER=smtp`, `MAIL_HOST`, `MAIL_PORT`, `MAIL_SCHEME`, `MAIL_USERNAME`, `MAIL_PASSWORD` dan `MAIL_FROM_ADDRESS` menurut penyedia SMTP. Setelah mengubah konfigurasi lokal jalankan `php artisan config:clear`. Pengujian lokal menggunakan penerima SMTP di loopback dan memverifikasi kode yang diterima.
5. Simpan `APP_KEY` secara privat dan pertahankan saat deploy. Dokumen baru dienkripsi memakai kunci aplikasi sebelum disimpan di database. Endpoint unduhan admin juga mendukung dokumen lama. Batasi akses ke backup database dan kunci.
6. Admin mengisi daftar fasilitas, URL HTTPS foto, dan koordinat di modul halte. Tandai verifikasi setelah operator memeriksa data lapangan. Halaman infrastruktur membaca hasilnya dari `/api/halte`.

## Lapor dan pekerjaan integrasi berikutnya

Halaman `/lapor` memakai `resources/views/pages/lapor.blade.php`, `resources/css/components/report.css` dan `resources/js/modules/reports.js`. Tampilan mengikuti ekspor Lapor yang diberikan pengguna. Navbar tetap glassmorphism dan mengikuti scroll. Lokasi dari query `halte` serta kategori kebersihan/antrean dari `kategori` diteruskan dari Peta Halte.

Pengiriman yang tersedia: **POST `/api/layanan/masukan`** dengan `{category, subject, message}`, sesi penumpang/supir dan CSRF. Topik UI dipetakan ke enum backend `Keluhan` atau `Lainnya`. Lokasi, waktu WIB, urgensi, kontak opsional dan rincian disimpan di `message`, bukan dibuang. Frontend membatasi judul 150 dan pesan di bawah 5.000 karakter. Konfirmasi hanya muncul setelah server menerima laporan; kegagalan mempertahankan isi form. GET endpoint yang sama memuat riwayat pribadi dan tanggapan. Admin diarahkan ke pengelolaan laporan; tamu diminta masuk sebelum mengirim. Kontak kosong tidak berarti anonim: backend masih menghubungkan laporan dengan akun.

Nomor hotline/WhatsApp belum tersedia menurut pengguna, jadi kartu berstatus **Segera tersedia** tanpa tautan telepon atau WhatsApp contoh. Statistik memakai nilai contoh hanya di mode demo. Backend dapat memasok `transit.feedback.statistics` berisi string tampilan `completion`, `responseTime`, `resolvedThisWeek`, `serviceHours`, `connectivity`; mode live tanpa nilai menampilkan tanda kosong.

Lampiran foto **belum diaktifkan**, karena endpoint saat ini tidak menyimpan berkas. Setelah backend mendukung multipart field `evidence`, validasi JPG/PNG/WebP maksimal 5 MB, penyimpanan privat dan akses operator berotorisasi, set `transit.feedback.attachmentsEnabled=true`. Frontend sudah memiliki pemilihan/drag-drop, pratinjau lokal, hapus foto dan pengiriman multipart. Object URL dibersihkan, foto tidak disimpan ke localStorage. Jangan menyalakan flag sebelum backend benar-benar menyimpan lampiran.

Backend berikutnya: kolom terstruktur untuk topik/lokasi/waktu/urgensi/kontak, aturan penanganan urgensi, lampiran privat dan retensi, statistik agregat, nomor bantuan terverifikasi; endpoint anonim hanya bila kebijakan dan anti-spam sudah disepakati.

## Peta halte dan kontrak tampilan

`resources/views/pages/peta.blade.php` dan `resources/js/modules/station-map.js` memakai data Laravel yang sama. ID rute dinamis didukung. Papan kedatangan menyaring perjalanan yang melewati halte pilihan, mengeluarkan bus yang sudah lewat/selesai, dan mengurutkan ETA yang tersedia. Nilai `arrivalByStop[index] = {state: 'approaching', minutes: 7}` boleh ditambahkan ke snapshot; tanpa ETA server, mode live menulis **Estimasi belum tersedia**. `passengers: null` tetap berarti belum tersedia, bukan nol.

Peta area memakai embed OpenStreetMap wilayah Purwokerto. Skema koridor terpisah menggambarkan urutan halte dan posisi laporan supir; bukan koordinat GPS. Tautan Google Maps mencari nama halte. Geolokasi pengguna tidak diminta. Data udara/suhu hanya contoh pada mode demo; mode live tidak memakai angka contoh. Backend dapat memasok fasilitas dan koordinat terverifikasi pada iterasi selanjutnya.

Pilihan tujuan hanya memuat halte sesudah asal pada arah yang sesuai. Di terminal akhir, frontend mencari arah keberangkatan balik yang valid. Link `/tiket?from=...&to=...&arah=...` meneruskan pilihan; `bus` hanya dicantumkan jika bus masih bisa mencapai asal dan searah pemesanan.

## Uji penerimaan

Jalankan php artisan test, npm test, dan npm run build. PassengerLifecycleTest memeriksa pemesanan ulang, tarif individual, verifikasi admin, dokumen privat, pembayaran tunai, serta laporan Jompo. Tes default memakai SQLite in-memory. Untuk tes kasus tersebut pada database MySQL terisolasi bernama smartstop_backend_test, gunakan konfigurasi PHPUnit lokal yang mengarah ke .env database uji dan jalankan hanya tests/Feature/PassengerLifecycleTest.php setelah migrasi.

Dari 26 tiket yang telah dikonfirmasi naik, empat bertujuan Jompo. Laporan Jompo pertama menghasilkan 22 dan laporan kedua tetap 22. Jalankan `php tests/Integration/last-seat.php` pada database uji MySQL tersebut. Uji kursi terakhir memakai dua koneksi database yang mengirim reservasi pada saat bersamaan. Hasil yang diharapkan satu tiket tersimpan dan satu respons 409.

## Audit integrasi 4 Desember 2026

Lingkungan lokal memakai db_smartstop_recovery pada MySQL/MariaDB XAMPP port 3306. Backup SQL dibuat sebelum penambahan tabel. Tabel dasar yang sudah ada dicatat sebagai baseline migrasi setelah pemeriksaan struktur. Migrasi tiket mendukung referensi INT UNSIGNED pada database lama dan BIGINT UNSIGNED pada database Laravel baru.

Pendaftaran pelajar menerima multipart document, institution dan student_number. Kolom users.registration_category menyimpan pilihan jenis pendaftaran. users.category menyimpan kategori tarif yang sudah disetujui admin. Setelah OTP, pelajar bisa login pada pilihan Pelajar sambil menunggu persetujuan kartu. Persetujuan mengaktifkan tarif pendidikan, penolakan/pencabutan tetap memakai tarif umum. Semua kartu baru disimpan terenkripsi di verifikasi_pendidikan. Login mendukung hash bcrypt Node lama dengan awalan 2a/2b dan memperbaruinya saat berhasil masuk.

Audit menjalankan login admin melalui formulir HTTP bersesi/CSRF, pembacaan seluruh modul admin, tes mutasi CRUD, tanggapan masukan, kotak masuk, OTP umum/pelajar, reset sandi, unggah gambar asli dan penolakan gambar palsu, verifikasi admin, alur tiket dan persaingan kursi terakhir. Pemeriksaan browser mencakup pergantian formulir umum/pelajar dan halaman login. Pengiriman ke email eksternal masih memerlukan SMTP tim. ETA memerlukan sumber prediksi operator. Koordinat/foto/fasilitas memerlukan pemeriksaan data lapangan. Pembayaran operasional memakai tunai yang dikonfirmasi supir.

## Pembayaran Midtrans

Saat memesan, payment_method menerima cash atau midtrans. Pilihan lama tanpa field tetap memakai cash. Harga selalu berasal dari tarif dan verifikasi di server. Bayar online tersedia di halaman /tiket ketika MIDTRANS_SERVER_KEY sudah diisi. Setelah pesanan tersimpan, halaman /pembayaran menampilkan tombol untuk membuka Snap Redirect. Client Key disiapkan untuk opsi Snap.js di masa depan. Snap Redirect menggunakan Server Key pada backend.

POST /api/penumpang/pesanan/{id}/bayar membuat satu checkout yang tersimpan untuk pesanan milik akun aktif. Permintaan berulang memakai checkout yang sama. POST /api/penumpang/pesanan/{id}/pembayaran/periksa membaca status langsung dari Midtrans. UI memeriksa status saat kembali dari halaman pembayaran dan menyediakan tombol pemeriksaan manual.

POST /api/midtrans/notification menerima callback tanpa sesi penumpang. Backend memeriksa SHA512(order_id + status_code + gross_amount + MIDTRANS_SIGNATURE_SECRET_KEY), kemudian membaca kembali status dari API Midtrans. Nominal dan ID order harus cocok. Notifikasi berulang tidak menambah tiket, tidak menambah okupansi, dan tidak mengembalikan pembayaran lunas menjadi pending. Status capture dengan fraud_status selain accept menunggu pemeriksaan. Kegagalan/kedaluwarsa membatalkan tiket yang masih reserved. Pembayaran yang datang setelah tiket terlewat tetap dicatat lunas dan needs_refund ditandai untuk tindak lanjut operator.

Untuk boarding online, supir mengirim confirm_boarding=true. Server mensyaratkan payment_status=paid. confirm_cash tetap dipakai untuk tiket tunai. Laporan tiba mempertahankan catatan pembayaran tiket yang sudah lunas.

Pada dashboard Midtrans Sandbox, isi Payment Notification URL dengan alamat HTTPS publik aplikasi diikuti /api/midtrans/notification. Alamat 127.0.0.1 hanya dapat dipakai di laptop. Selama URL publik belum tersedia, tombol Periksa pembayaran dan pemeriksaan saat kembali dari Midtrans dapat digunakan.

Jika permintaan pembuatan checkout terputus sehingga hasilnya belum pasti, pembayaran ditandai unknown dan duplikasi checkout dicegah. Periksa status dan tindak lanjuti melalui dashboard operator sebelum membuat pesanan pengganti. Refund finansial dilakukan operator di dashboard Midtrans.

Referensi implementasi tersedia pada [panduan Snap](https://docs.midtrans.com/docs/snap-snap-integration-guide), [Access Keys](https://docs.midtrans.com/docs/access-keys), dan [Get Transaction Status](https://docs.midtrans.com/reference/get-transaction-status).

## Halaman pemesanan, pembayaran dan struk

### Pemulihan OTP dan persetujuan akun

`OTP_SECRET` dapat diisi terpisah. Jika kosong/tidak ada, `OtpService` menurunkan kunci HMAC khusus OTP dari `APP_KEY` menggunakan label `smartstop:email-otp:v1`; nilai rahasia tidak ditampilkan ke pengguna. `APP_KEY` tetap wajib dan harus stabil. Jangan mengganti kunci di tengah proses verifikasi: OTP yang dibuat dengan kunci lama tidak cocok dengan kunci baru. Audit lanjutan menemukan pengiriman SMTP langsung berhasil sementara permintaan web gagal sebelum pengiriman karena `OTP_SECRET` hilang; regresi kini menguji pendaftaran, pembuatan, pengiriman dan verifikasi OTP dengan konfigurasi tersebut, bukan hanya koneksi SMTP.

Pendaftaran yang berhasil menyimpan akun selalu mengembalikan 201 dengan `requiresVerification=true`; `otp_sent` membedakan pengiriman berhasil dan gagal. Blade tetap mengarahkan ke `/verifikasi-email` jika SMTP gagal setelah akun tersimpan. Email yang sudah terdaftar juga diarahkan ke halaman ini untuk pemulihan, tanpa membuat akun kedua. Kesalahan validasi data tetap ditampilkan di formulir daftar.

Pengiriman ulang tetap melalui `POST /api/auth/resend-verification`. Pengguna umum/pelajar yang emailnya belum diverifikasi dapat meminta kode berkali-kali dengan jeda 60 detik. Permintaan terlalu cepat menghasilkan 429 dan `Retry-After: 60`; kode terbaru membatalkan kode sebelumnya, berlaku lima menit dan hanya sekali pakai. Kegagalan kirim ditampilkan sebagai kegagalan, tidak sebagai sukses. Form kirim ulang dapat mengisi email langsung, termasuk saat sesi pendaftaran sudah hilang.

Admin membuka **Kelola Akun → Verifikasi email**, memeriksa identitas dan mengisi alasan minimal 10 karakter. Endpoint `POST /api/admin/akun/{id}/verifikasi-email` hanya tersedia untuk admin bersesi dengan perlindungan origin/CSRF yang sama. Tindakan mencatat waktu verifikasi, membatalkan OTP registrasi yang belum digunakan, dan menulis admin ID, user ID serta alasan pada log audit aplikasi. Akun yang dinonaktifkan tidak dapat diaktifkan melalui tindakan ini.

Email dan kartu pendidikan diperiksa terpisah. Sesudah email diverifikasi sendiri atau oleh admin, akun pelajar/mahasiswa tetap tidak dapat login sampai kartunya **Disetujui** melalui **Verifikasi Pendidikan**. Penolakan/pencabutan persetujuan turut menutup akses sesi lama. Pemeriksaan yang sama diterapkan pada login, API bersesi dan identitas halaman Blade. Akun umum dapat login setelah verifikasi email. Tidak ada pembuatan akun supir/admin melalui pendaftaran publik.

Audit 5 Desember 2026 menguji pengiriman email sebenarnya menggunakan konfigurasi lokal dan penerima mengonfirmasi email masuk inbox. Tes otomatis juga mencakup kegagalan SMTP, redirect pendaftaran, pemulihan kirim ulang, permintaan berulang setelah jeda, penolakan kode lama, verifikasi manual admin, larangan akses non-admin, dan akun/sesi lama yang belum memenuhi persyaratan. Pengujian browser admin memakai database QA terpisah.

Mode `SMARTSTOP_DATA_MODE=live` memakai tiga halaman Blade: `/tiket` untuk pemesanan Umum/Pelajar dan riwayat, `/pembayaran?order={id}` untuk metode dan status pembayaran, serta `/struk?order={id}` untuk kode per penumpang. Ketiganya memakai gaya `commerce.css`, komponen tahap yang sama, navbar mengikuti scroll, animasi masuk yang menghormati reduced motion, serta susunan satu kolom di HP. Mode demo tetap terpisah dari pesanan operasional.

Rute, ID halte, jadwal, armada dan tarif mengikuti data backend. Daftar tujuan hanya menampilkan halte setelah asal pada arah rute tersebut. Query `arah`, `from`, `to`, `origin_id` dan `destination_id` tetap dapat mengisi pilihan perjalanan dari halaman layanan. Teman tanpa kode dikenai tarif umum; kode pendamping tetap memakai verifikasi akun teman melalui kontrak backend yang sudah ada. Ringkasan sebelum memesan merupakan perkiraan; setelah memesan, total dan rincian tiket selalu berasal dari respons API.

Tidak ada perubahan pada API, autentikasi, skema database, konfigurasi Midtrans, callback atau `.env`. Halaman pembayaran/struk membaca daftar pesanan milik akun dari endpoint yang sama, lalu memilih ID pesanan yang diminta. Pengunjung diminta masuk; ID di luar daftar akun tidak menampilkan detail. Sesudah POST pemesanan, frontend membuka halaman pembayaran dengan ID yang diterima. Pemeriksaan kembali dari Midtrans lewat `/tiket?payment=return` tetap didukung. Daftar pesanan dan status halaman diperbarui setiap 15 detik selama tab aktif; pemeriksaan ke provider tetap memakai tombol/return flow yang tersedia.

Tunai belum lunas sampai supir mengonfirmasi. Pembayaran grup menampilkan status sebagian dibayar bila baru beberapa tiket lunas. Status online pending, pemeriksaan, gagal, kedaluwarsa dan kebutuhan refund tidak diubah menjadi sukses oleh frontend. Struk menampilkan status perjalanan dan pembayaran tiap tiket, kode yang dapat disalin, serta tombol cetak/simpan PDF melalui dialog browser. Pemeriksaan supir tetap memakai kode manual; halaman ini tidak menambahkan pemindai QR.

Validasi revisi: 53 tes Laravel (671 assertions), 18 tes frontend dan build Vite. Pemeriksaan browser memakai database SQLite khusus QA, bukan database tim, dengan lebar desktop 1440 px dan HP 390 px. Alur tunai empat penumpang berhasil membuat pesanan, membuka pembayaran dan struk, serta menyalin kode. Varian pelajar, status online tertunda/lunas/refund dan kegagalan pemeriksaan turut diperiksa. Tidak ada transaksi Midtrans sungguhan yang dilakukan pada pemeriksaan visual ini.

## Penghapusan permanen admin

### Pembatalan tiket dan pratinjau kartu

Riwayat Pembelian menampilkan **Batalkan tiket**, kemudian admin memilih penumpang pada detail pesanan, mengisi alasan dan mengonfirmasi. `POST /api/admin/riwayat-pembelian/{id}/tiket/{code}/batalkan` memerlukan sesi admin dan alasan 10–250 karakter. Operasi mengunci perjalanan, pesanan, pembayaran dan tiket dalam urutan yang sama dengan boarding/settlement. Tiket menjadi `cancelled` dengan status administrasi `done`; pesanan, tiket, nominal awal, pembayaran dan alasan tetap tersimpan. Pembatalan ulang aman dan tiket penumpang lain tidak berubah. Tiket `boarded`/`completed` tidak dapat dibatalkan melalui endpoint ini.

Tiket lunas tetap memiliki catatan pembayaran lunas. Pembayaran online ditandai `needs_refund`; untuk tunai, kebutuhan tindak lanjut ditampilkan dari tiket batal yang sudah lunas. Fitur ini tidak mentransfer uang atau otomatis mengklaim refund selesai. Checkout ulang pesanan yang mengandung tiket batal ditolak. Settlement terlambat tidak mengaktifkan tiket batal kembali. Notifikasi partial refund tidak membatalkan tiket lain dalam grup dan tetap memerlukan rekonsiliasi operator; notifikasi refund penuh memakai alur provider yang sudah ada. Pengguna dapat melihat status masing-masing tiket pada struk.

Verifikasi Pendidikan kini menampilkan foto JPG/PNG dari `GET /api/admin/verifikasi/{id}/pratinjau`, beserta **Lihat foto ukuran penuh** dan **Unduh kartu**. PDF memiliki tautan pratinjau tersendiri. Endpoint memakai otorisasi admin yang sama, mendekripsi dokumen di server, membatasi MIME dan memakai `private, no-store`, `nosniff` serta nama file aman. Endpoint unduhan lama tetap memakai attachment. Berkas tidak dipindahkan ke folder publik.

DELETE pada /api/admin/akun/{id}, /halte/{id}, /rute/{id}, /kendaraan/{id}, /jadwal/{id}, dan /informasi/{id} menghapus baris database dalam transaksi. UI menampilkan Hapus dan meminta konfirmasi nama serta ID. Respons sukses diberikan setelah transaksi selesai. Permintaan ulang untuk ID yang sudah hilang menghasilkan 404.

Penghapusan rute turut menghapus urutan haltenya. Penghapusan jadwal turut menghapus daftar hari. Penghapusan akun penumpang/supir turut menghapus dokumen pendidikan, masukan, notifikasi, kode pendamping, OTP dan sesi milik akun. Akun admin tidak dapat dihapus dari endpoint pengelolaan akun.

Data yang masih dirujuk oleh jadwal, perjalanan, pesanan atau tiket menghasilkan 409 dengan alasan relasinya. Pemeriksaan turut mencakup data lama yang nonaktif. Seluruh perubahan dibatalkan jika foreign key menolak penghapusan. Operator perlu menyelesaikan relasi terlebih dahulu. Pemeriksaan data historis tiket berlaku terhadap tiket yang masih aktif maupun yang sudah selesai.
