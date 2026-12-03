# Integrasi setelah migrasi Laravel Blade

## Kontrak saat ini

Tampilan dirender Blade, interaksi memakai JavaScript native. Tidak ada React/Express/SPA. Controller API dan tabel MySQL tim dipertahankan. Migrasi frontend tidak menjalankan migrasi atau seeder pada database tim.

`app/Services/TransitViewData.php` memasok data publik. `SMARTSTOP_DATA_MODE=demo` memakai `resources/data/transit.json`; `live` membaca `rute`, `rute_halte`, `halte`, `tarif`, `kendaraan`, `perjalanan`. Beranda dan peta memakai snapshot `/status-armada` setiap 15 detik pada tab aktif. Visual adalah skema urutan halte, bukan GPS.

Mode live menampilkan jumlah penumpang/ETA belum tersedia jika backend belum memberikannya. Posisi mengikuti `last_stop_id`, tidak bergerak simulasi. Skema `perjalanan` belum mempunyai waktu laporan halte, jadi UI tidak mengarang timestamp laporan dari waktu mulai.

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

## Tiket dan pekerjaan backend

POST `/tiket/tinjau` memvalidasi urutan dua halte, keberangkatan masa depan WIB, nama, maksimal lima orang, file teman pendidikan JPG/PNG/PDF maksimal 5 MB. Harga dihitung server berdasarkan kategori/tarif, tidak dari input harga browser. File simulasi diperiksa tanpa disimpan/disetujui. Struk `DEMO-*` bukan tiket operasional.

Belum ada endpoint tiket/pembayaran/boarding. Frontend tidak membuat transaksi atau mengubah hitungan penumpang. Backend perlu:

1. Reservasi per `trip_id` dengan ID halte asal/tujuan, daftar penumpang, harga server, kapasitas, masa berlaku reservasi.
2. Pemeriksaan identitas teman, tarif tiap penumpang, dokumen privat, status verifikasi.
3. Pembayaran idempoten, konfirmasi penyedia, penerbitan tiket, validasi boarding. Reservasi/pembayaran tidak berarti sudah naik.
4. Saat supir melaporkan tiba: dalam transaksi yang sama, selesaikan tiket **yang sudah boarding** dan bertujuan halte itu, termasuk halte terlewati jika loncat laporan diizinkan. Permintaan ulang tidak boleh mengurangi dua kali atau membuat hitungan negatif.
5. Snapshot per perjalanan: `vehicle_id`, `route_id`, `last_stop_id`, `reported_at`, `passengers`, `capacity`, `movement`, ETA bila tersedia. Jangan kirim identitas pribadi penumpang/supir ke publik.

Admin menetapkan bus/rute/supir/hari/jam melalui jadwal. Supir hanya boleh mengubah perjalanan penugasannya. Kepemilikan, kapasitas, urutan, konkurensi, idempotensi, otorisasi wajib dijaga server.

## Lapor dan pekerjaan integrasi berikutnya

Halaman `/lapor` memakai `resources/views/pages/lapor.blade.php`, `resources/css/components/report.css` dan `resources/js/modules/reports.js`. Tampilan mengikuti ekspor Lapor yang diberikan pengguna. Navbar tetap glassmorphism dan mengikuti scroll. Lokasi dari query `halte` serta kategori kebersihan/antrean dari `kategori` diteruskan dari Peta Halte.

Pengiriman yang tersedia: **POST `/api/layanan/masukan`** dengan `{category, subject, message}`, sesi penumpang/supir dan CSRF. Topik UI dipetakan ke enum backend `Keluhan` atau `Lainnya`. Lokasi, waktu WIB, urgensi, kontak opsional dan rincian disimpan di `message`, bukan dibuang. Frontend membatasi judul 150 dan pesan di bawah 5.000 karakter. Konfirmasi hanya muncul setelah server menerima laporan; kegagalan mempertahankan isi form. GET endpoint yang sama memuat riwayat pribadi dan tanggapan. Admin diarahkan ke pengelolaan laporan; tamu diminta masuk sebelum mengirim. Kontak kosong tidak berarti anonim: backend masih menghubungkan laporan dengan akun.

Nomor hotline/WhatsApp belum tersedia menurut pengguna, jadi kartu berstatus **Segera tersedia** tanpa tautan telepon atau WhatsApp contoh. Statistik memakai nilai contoh hanya di mode demo. Backend dapat memasok `transit.feedback.statistics` berisi string tampilan `completion`, `responseTime`, `resolvedThisWeek`, `serviceHours`, `connectivity`; mode live tanpa nilai menampilkan tanda kosong.

Lampiran foto **belum diaktifkan**, karena endpoint saat ini tidak menyimpan berkas. Setelah backend mendukung multipart field `evidence`, validasi JPG/PNG/WebP maksimal 5 MB, penyimpanan privat dan akses operator berotorisasi, set `transit.feedback.attachmentsEnabled=true`. Frontend sudah memiliki pemilihan/drag-drop, pratinjau lokal, hapus foto dan pengiriman multipart. Object URL dibersihkan, foto tidak disimpan ke localStorage. Jangan menyalakan flag sebelum backend benar-benar menyimpan lampiran.

Backend berikutnya: kolom terstruktur untuk topik/lokasi/waktu/urgensi/kontak, aturan penanganan urgensi, lampiran privat dan retensi, statistik agregat, nomor bantuan terverifikasi; endpoint anonim hanya bila kebijakan dan anti-spam sudah disepakati. Tidak ada perubahan controller, migrasi, `.env` atau database tim dalam pekerjaan visual ini. Tes API memakai SQLite memory.

## Peta halte dan kontrak tampilan

`resources/views/pages/peta.blade.php` dan `resources/js/modules/station-map.js` memakai data Laravel yang sama. ID rute dinamis didukung. Papan kedatangan menyaring perjalanan yang melewati halte pilihan, mengeluarkan bus yang sudah lewat/selesai, dan mengurutkan ETA yang tersedia. Nilai `arrivalByStop[index] = {state: 'approaching', minutes: 7}` boleh ditambahkan ke snapshot; tanpa ETA server, mode live menulis **Estimasi belum tersedia**. `passengers: null` tetap berarti belum tersedia, bukan nol.

Peta area memakai embed OpenStreetMap wilayah Purwokerto. Skema koridor terpisah menggambarkan urutan halte dan posisi laporan supir; bukan koordinat GPS. Tautan Google Maps mencari nama halte. Geolokasi pengguna tidak diminta. Data udara/suhu hanya contoh pada mode demo; mode live tidak memakai angka contoh. Backend dapat memasok fasilitas dan koordinat terverifikasi pada iterasi selanjutnya.

Pilihan tujuan hanya memuat halte sesudah asal pada arah yang sesuai. Di terminal akhir, frontend mencari arah keberangkatan balik yang valid. Link `/tiket?from=...&to=...&arah=...` meneruskan pilihan; `bus` hanya dicantumkan jika bus masih bisa mencapai asal dan searah pemesanan. Ini tetap alur simulasi tiket sampai endpoint reservasi per perjalanan tersedia.

## Prioritas backend untuk sesi kerja berikutnya

1. Samakan basis Laravel tim sebelum menggabungkan fitur: migrasi Blade berada di `codex/laravel-blade-migration`, belum di `origin/main` ketika pekerjaan visual ini dibuat. Tinjau perubahan dan merge bersama, lalu isi `.env` lokal/MySQL/SMTP masing-masing.
2. Kerjakan satu alur lengkap reservasi → konfirmasi pembayaran → boarding → tiba di tujuan. Simpan tiap penumpang dengan `trip_id`, ID halte asal/tujuan, tarif server, status dan masa berlaku reservasi. Batasi lima orang dan periksa kapasitas dalam transaksi.
3. Saat supir tiba, kurangi hanya penumpang yang sudah boarding dan harus turun. Uji laporan halte berulang, permintaan bersamaan, halte terlewati, dan jumlah tidak boleh negatif. Jangan menghitung pembelian sebagai penumpang yang sudah naik.
4. Lengkapi snapshot publik dengan waktu laporan, kapasitas, jumlah penumpang, status gerak dan ETA bila tersedia. Pastikan supir hanya dapat memperbarui perjalanan penugasannya dari admin.
5. Uji OTP email sungguhan, dokumen pelajar privat dan persetujuan admin, kemudian uji alur tadi di MySQL tim. Jangan memindahkan kartu pelajar ke `public/images`.

## Alur kerja tim

Frontend mengerjakan `resources/views`, `resources/css`, `resources/js`; backend mengerjakan controller/API, layanan data dan migrasi. Koordinasikan file bersama (`routes/web.php`, paket/dependensi, kontrak data). Branch terpisah mengurangi tumpang tindih, tetapi tidak menjamin bebas konflik. Jangan push `.env`/dokumen pengguna dan jangan mengganti file rekan dengan versi lama saat menyelesaikan konflik.

Satu origin Laravel untuk sesi. Anggota mengisi `.env` lokal dari `.env.example`; jangan push kredensial/dokumen pengguna. Setelah pull: `composer install`, `composer setup:local`, `npm ci`, `npm run build`. Backend meninjau migrasi sebelum menjalankan pada MySQL.

PHPUnit memakai SQLite memory yang dipaksa di `phpunit.xml`. Tes mencakup rendering Blade, guard peran, login/logout berbagi sesi API, validasi pesanan/kartu, struk, dan mode live tanpa fallback data palsu. Pengujian MySQL/SMTP lingkungan tim tetap perlu sebelum operasional.
