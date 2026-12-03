<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use RuntimeException;

class AdminUserSeeder extends Seeder
{
    public function run(): void
    {
        $name = trim((string) config('smartstop.admin.name'));
        $email = strtolower(trim((string) config('smartstop.admin.email')));
        $password = (string) config('smartstop.admin.password');

        if ($name === '' || $email === '' || $password === '') {
            $this->command?->warn('AdminUserSeeder dilewati: ADMIN_NAME, ADMIN_EMAIL, atau ADMIN_PASSWORD belum diisi di .env.');
            return;
        }

        if (mb_strlen($password) < 12 || strlen($password) > 72) {
            throw new RuntimeException('Password admin minimal 12 karakter dan maksimal 72 byte.');
        }

        $passwordHash = Hash::make($password, [
            'rounds' => (int) config('hashing.bcrypt.rounds', 12),
        ]);

        $existing = User::where('email', $email)->first();

        if ($existing) {
            $existing->update([
                'name' => $name,
                'role' => 'admin',
                'status' => 'aktif',
                'password_hash' => $passwordHash,
                'email_verified_at' => $existing->email_verified_at ?? now(),
            ]);
            return;
        }

        User::create([
            'name' => $name,
            'email' => $email,
            'password_hash' => $passwordHash,
            'role' => 'admin',
            'category' => 'umum',
            'status' => 'aktif',
            'email_verified_at' => now(),
        ]);
    }
}
