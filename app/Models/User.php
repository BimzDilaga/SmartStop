<?php

namespace App\Models;

use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Support\Facades\Hash;

class User extends Authenticatable
{
    protected $table = 'users';

    protected $fillable = [
        'name',
        'email',
        'phone',
        'password_hash',
        'role',
        'category',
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

        return password_get_info($value)['algo'] !== null;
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

        return Hash::check($plainPassword, (string) $this->password_hash);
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
