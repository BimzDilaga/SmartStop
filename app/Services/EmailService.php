<?php

namespace App\Services;

use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

class EmailService
{
    public function sendOTP(string $email, string $otp, string $purpose): void
    {
        if (config('app.env') === 'local' && config('smartstop.otp_mode') === 'console') {
            Log::info('===== SMARTSTOP OTP =====', [
                'email' => $email,
                'kode' => $otp,
                'tujuan' => $purpose,
                'berlaku' => '5 menit',
            ]);
            return;
        }

        if (in_array(config('mail.default'), ['log', 'array'], true) && ! app()->environment('testing')) {
            throw new \RuntimeException('Konfigurasikan pengiriman email SMTP untuk OTP.');
        }

        $body = "Kode OTP Anda adalah {$otp}.\nKode berlaku selama 5 menit.\nJangan bagikan kode ini kepada siapa pun.";

        Mail::raw($body, function ($message) use ($email) {
            $message->to($email)->subject('Kode Verifikasi SmartStop');
        });
    }
}
