# SmartStop
Website SmartStop Project MK — **Laravel 11 + React/Vite**.

## Persiapan Backend Laravel 11 & Hashing Admin

1. Salin `.env.example` menjadi `.env` dan isi konfigurasi database MySQL (`DB_*`), `OTP_SECRET`, serta akun admin (`ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` minimal 12 karakter).
2. Install dependensi PHP & generate key Laravel:
   ```bash
   composer install
   php artisan key:generate
   ```
3. Jalankan migrasi & seeder (password admin otomatis di-hash menggunakan **Bcrypt cost 12**):
   ```bash
   php artisan migrate --seed
   ```
   Atau buat akun admin lewat Artisan command:
   ```bash
   php artisan smartstop:create-admin
   ```
   Untuk memeriksa dan mengonversi akun admin lama yang belum ter-hash ke Bcrypt:
   ```bash
   php artisan smartstop:hash-admins
   ```
4. Jalankan server Laravel & Vite:
   ```bash
   php artisan serve --host=127.0.0.1 --port=8000
   npm install
   npm run dev
   ```

Panduan endpoint, mode demo/API, status integrasi, dan alur tiket–supir: [docs/FRONTEND_API.md](docs/FRONTEND_API.md).

Uji logika frontend: `node --test tests/frontend.test.mjs`. Uji PHPUnit: `php artisan test`. Build: `npm run build`.
