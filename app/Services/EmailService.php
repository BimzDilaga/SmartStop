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

        if (config('mail.default') === 'smtp' && ! app()->environment('testing')) {
            $host = (string) config('mail.mailers.smtp.host', '');
            $username = (string) config('mail.mailers.smtp.username', '');
            $password = (string) config('mail.mailers.smtp.password', '');
            $localMailbox = app()->environment('local') && in_array($host, ['127.0.0.1', 'localhost', '::1'], true);
            if ($host === '' || (! $localMailbox && ($username === '' || $password === ''))) {
                throw new \RuntimeException('SMTP Gmail belum dikonfigurasi. Isi MAIL_HOST, MAIL_USERNAME, dan App Password pada MAIL_PASSWORD di .env.');
            }
        }

        $isReset = $purpose === 'reset_password';
        $subject = $isReset ? 'Kode Reset Kata Sandi SmartStop' : 'Kode Verifikasi Akun SmartStop';
        $actionLabel = $isReset ? 'reset kata sandi akun SmartStop' : 'verifikasi pendaftaran akun SmartStop';
        $body = "Halo,\n\nKode OTP untuk {$actionLabel} Anda adalah:\n\n{$otp}\n\nKode ini berlaku selama 5 menit dan hanya dapat digunakan satu kali.\nJangan bagikan kode ini kepada siapa pun.\n\nSalam,\nTim SmartStop";

        $smtpUsername = (string) config('mail.mailers.smtp.username', '');
        $fromAddress = (string) config('mail.from.address', '');
        $fromName = (string) config('mail.from.name', 'SmartStop');
        if ($smtpUsername !== '' && ($fromAddress === '' || $fromAddress === 'noreply@example.test')) {
            $fromAddress = $smtpUsername;
        }

        Mail::raw($body, function ($message) use ($email, $subject, $fromAddress, $fromName) {
            if ($fromAddress !== '') {
                $message->from($fromAddress, $fromName);
            }
            $message->to($email)->subject($subject);
        });
    }
}
