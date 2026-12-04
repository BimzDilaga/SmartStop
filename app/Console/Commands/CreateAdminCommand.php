<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Hash;

class CreateAdminCommand extends Command
{
    protected $signature = 'smartstop:create-admin
                            {--name= : Nama admin (default dari ADMIN_NAME)}
                            {--email= : Email admin (default dari ADMIN_EMAIL)}
                            {--password= : Password admin minimal 12 karakter (default dari ADMIN_PASSWORD)}';

    protected $description = 'Membuat akun admin SmartStop dengan password ter-hash Bcrypt';

    public function handle(): int
    {
        $name = trim((string) ($this->option('name') ?: config('smartstop.admin.name')));
        $email = strtolower(trim((string) ($this->option('email') ?: config('smartstop.admin.email'))));
        $password = (string) ($this->option('password') ?: config('smartstop.admin.password'));

        if ($name === '' || $email === '' || $password === '') {
            $this->error('Konfigurasi admin belum lengkap di .env (ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD).');
            return self::FAILURE;
        }

        if (mb_strlen($password) < 12 || strlen($password) > 72) {
            $this->error('Password admin minimal 12 karakter dan maksimal 72 byte.');
            return self::FAILURE;
        }

        if (! filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $this->error('Alamat email admin tidak valid.');
            return self::FAILURE;
        }

        $existing = User::where('email', $email)->first();
        if ($existing && $existing->role !== 'admin') {
            $this->error('Email sudah digunakan oleh akun lain.');
            return self::FAILURE;
        }
        if ($existing) {
            $this->info('Akun admin dengan email ini sudah tersedia.');
            return self::SUCCESS;
        }

        $admin = User::create([
            'name' => $name,
            'email' => $email,
            'password_hash' => Hash::make($password, [
                'rounds' => (int) config('hashing.bcrypt.rounds', 12),
            ]),
            'role' => 'admin',
            'category' => 'umum',
            'status' => 'aktif',
            'email_verified_at' => now(),
        ]);

        $this->info('Admin berhasil dibuat dengan password Bcrypt!');
        $this->line('ID: '.$admin->id);
        $this->line('Email: '.$admin->email);

        return self::SUCCESS;
    }
}
