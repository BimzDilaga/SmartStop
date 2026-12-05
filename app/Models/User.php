<?php

namespace App\Models;

use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Support\Facades\Hash;

class User extends Authenticatable
{
    public static function needsEducationApproval(object $user): bool
    {
        return $user->role === 'penumpang'
            && (in_array($user->registration_category ?? null, ['pelajar', 'mahasiswa'], true)
                || in_array($user->category ?? null, ['pelajar', 'mahasiswa'], true))
            && !\Illuminate\Support\Facades\DB::table('verifikasi_pendidikan')->where('user_id', $user->id)->where('status', 'Disetujui')->exists();
    }

    protected $table = 'users';

    protected $fillable = [
        'name',
        'email',
        'phone',
        'password_hash',
        'role',
        'category',
        'registration_category',
        'status',
        'email_verified_at',
        'created_by',
    ];

    protected $hidden = [
        'password_hash',
    ];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
        ];
    }

    public function getAuthPasswordName(): string
    {
        return 'password_hash';
    }

    public function getAuthPassword(): string
    {
        return (string) $this->password_hash;
    }

    public static function isPasswordHashed(?string $value): bool
    {
        if (!is_string($value) || $value === '') {
            return false;
        }

        return password_get_info($value)['algo'] !== null
            || preg_match('/^\$2[ab]\$[0-9]{2}\$[.\/A-Za-z0-9]{53}$/', $value) === 1;
    }

    public function setPasswordHashAttribute(?string $value): void
    {
        if ($value === null || $value === '') {
            $this->attributes['password_hash'] = $value;
            return;
        }

        $this->attributes['password_hash'] = self::isPasswordHashed($value)
            ? $value
            : Hash::make($value, ['rounds' => (int) config('hashing.bcrypt.rounds', 12)]);
    }

    public function verifyPassword(string $plainPassword): bool
    {
        if (!self::isPasswordHashed($this->password_hash)) {
            return false;
        }

        $hash = (string) $this->password_hash;
        if (str_starts_with($hash, '$2a$') || str_starts_with($hash, '$2b$')) {
            $hash = '$2y$'.substr($hash, 4);
        }
        return Hash::check($plainPassword, $hash);
    }

    public function toPublicArray(): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'phone' => $this->phone,
            'role' => $this->role,
            'category' => $this->category,
            'status' => $this->status,
        ];
    }
}
