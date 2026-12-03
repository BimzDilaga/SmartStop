<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class HashAdminPasswordsCommand extends Command
{
    protected $signature = 'smartstop:hash-admins';

    protected $description = 'Memastikan seluruh password akun admin sudah di-hash menggunakan Bcrypt';

    public function handle(): int
    {
        $rounds = (int) config('hashing.bcrypt.rounds', 12);
        $admins = DB::table('users')
            ->where('role', 'admin')
            ->get(['id', 'email', 'password_hash']);

        if ($admins->isEmpty()) {
            $this->warn('Belum ada akun admin di database.');
            return self::SUCCESS;
        }

        $updated = 0;

        foreach ($admins as $admin) {
            $stored = (string) $admin->password_hash;

            if ($stored === '') {
                $this->warn("Admin ID {$admin->id} ({$admin->email}) memiliki password kosong dan dilewati.");
                continue;
            }

            if (!User::isPasswordHashed($stored)) {
                DB::table('users')
                    ->where('id', $admin->id)
                    ->update([
                        'password_hash' => Hash::make($stored, ['rounds' => $rounds]),
                        'updated_at' => now(),
                    ]);
                $updated++;
            } elseif (Hash::needsRehash($stored, ['rounds' => $rounds])) {
                $this->line("Admin ID {$admin->id} ({$admin->email}) sudah ter-hash (akan di-rehash otomatis saat login).");
            }
        }

        $this->info("Pemeriksaan selesai. {$updated} akun admin diperbarui ke hash Bcrypt.");

        return self::SUCCESS;
    }
}
