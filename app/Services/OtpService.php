<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use RuntimeException;

class OtpService
{
    public function __construct(private readonly EmailService $emailService)
    {
    }

    public function hashOTP(int $userId, string $purpose, string $otp): string
    {
        $secret = (string) config('smartstop.otp_secret');
        if ($secret === '') {
            $appKey = (string) config('app.key');
            if ($appKey === '') {
                throw new RuntimeException('APP_KEY belum tersedia untuk keamanan OTP.');
            }
            // Purpose-separated derivation keeps OTP hashes keyed and stable
            // when a team's .env has APP_KEY but no optional OTP_SECRET.
            $secret = hash_hmac('sha256', 'smartstop:email-otp:v1', $appKey);
        }

        return hash_hmac('sha256', "{$userId}:{$purpose}:{$otp}", $secret);
    }

    public function createOTP(int $userId, string $email, string $purpose): bool
    {
        $otp = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);

        $created = DB::transaction(function () use ($userId, $purpose, $otp) {
            DB::table('users')
                ->where('id', $userId)
                ->lockForUpdate()
                ->first(['id']);

            $recent = DB::table('email_otps')
                ->where('user_id', $userId)
                ->where('purpose', $purpose)
                ->whereNull('used_at')
                ->where('created_at', '>', now()->subSeconds(60))
                ->exists();

            if ($recent) {
                return false;
            }

            DB::table('email_otps')
                ->where('user_id', $userId)
                ->where('purpose', $purpose)
                ->whereNull('used_at')
                ->update(['used_at' => now()]);

            DB::table('email_otps')->insert([
                'user_id' => $userId,
                'otp_hash' => $this->hashOTP($userId, $purpose, $otp),
                'purpose' => $purpose,
                'attempts' => 0,
                'expires_at' => now()->addMinutes(5),
                'created_at' => now(),
            ]);

            return true;
        });

        if (!$created) {
            return false;
        }

        try {
            $this->emailService->sendOTP($email, $otp, $purpose);
        } catch (\Throwable $error) {
            report($error);
            DB::table('email_otps')->where('user_id', $userId)->where('purpose', $purpose)
                ->where('otp_hash', $this->hashOTP($userId, $purpose, $otp))->whereNull('used_at')->update(['used_at' => now()]);
            abort(503, 'Email OTP belum terkirim. Silakan kirim ulang.');
        }
        return true;
    }

    public function verifyOTP(int $userId, string $otp, string $purpose, ?callable $action = null): bool
    {
        return DB::transaction(function () use ($userId, $otp, $purpose, $action) {
            DB::table('users')
                ->where('id', $userId)
                ->lockForUpdate()
                ->first(['id']);

            $record = DB::table('email_otps')
                ->where('user_id', $userId)
                ->where('purpose', $purpose)
                ->whereNull('used_at')
                ->where('expires_at', '>', now())
                ->where('attempts', '<', 5)
                ->orderByDesc('id')
                ->lockForUpdate()
                ->first();

            if (!$record) {
                return false;
            }

            DB::table('email_otps')
                ->where('id', $record->id)
                ->increment('attempts');

            $expected = (string) $record->otp_hash;
            $actual = $this->hashOTP($userId, $purpose, $otp);

            if (!hash_equals($expected, $actual)) {
                return false;
            }

            DB::table('email_otps')
                ->where('id', $record->id)
                ->update(['used_at' => now()]);

            if ($action !== null) {
                $action();
            }

            return true;
        });
    }
}
