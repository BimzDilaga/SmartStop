<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Api\AuthController as ApiAuth;
use App\Http\Controllers\Controller;
use Illuminate\Http\Request;

class AuthController extends Controller
{
    public function form(Request $request, string $mode = 'masuk', string $role = 'penumpang')
    {
        return view('auth.form', compact('mode', 'role'));
    }

    public function submit(Request $request, ApiAuth $api, string $action = 'login')
    {
        $methods = ['login' => 'passengerLogin', 'admin' => 'adminLogin', 'supir' => 'driverLogin', 'register' => 'register', 'verify' => 'verifyEmail', 'resend' => 'resendVerification', 'forgot' => 'forgotPassword', 'reset' => 'resetPassword', 'logout' => 'logout'];
        abort_unless(isset($methods[$action]), 404);
        if (in_array($action, ['register', 'resend'], true)) {
            $request->session()->put('auth.pending_email', strtolower(trim((string) $request->input('email'))));
        }
        try {
            $response = $api->{$methods[$action]}($request);
        } catch (\Illuminate\Validation\ValidationException $error) {
            return back()->withErrors($error->errors())->withInput($request->only('name', 'email', 'phone', 'category', 'institution', 'student_number'));
        } catch (\Symfony\Component\HttpKernel\Exception\HttpExceptionInterface $error) {
            report($error);
            if ($action === 'resend') return redirect('/verifikasi-email')->withErrors(['form' => $error->getMessage() ?: 'OTP belum terkirim. Coba kirim ulang.']);

            return back()->withErrors(['form' => $error->getMessage() ?: 'Layanan akun belum dapat dihubungi. Silakan coba lagi.'])->withInput($request->only('name', 'email', 'phone', 'category', 'institution', 'student_number'));
        } catch (\Throwable $error) {
            report($error);
            if ($action === 'resend') return redirect('/verifikasi-email')->withErrors(['form' => 'OTP belum terkirim. Coba kirim ulang atau hubungi admin.']);

            return back()->withErrors(['form' => 'Layanan akun belum dapat dihubungi. Silakan coba lagi.'])->withInput($request->only('name', 'email', 'phone', 'category', 'institution', 'student_number'));
        }
        $payload = $response->getData(true);
        if ($response->getStatusCode() >= 400) {
            if ($action === 'login' && ($payload['data']['requiresVerification'] ?? false)) {
                $request->session()->put('auth.pending_email', strtolower(trim((string) $request->input('email'))));
                return redirect('/verifikasi-email')->with('notice', $payload['message']);
            }
            if ($action === 'register' && $response->getStatusCode() === 409) {
                return redirect('/verifikasi-email')->with('notice', 'Email sudah terdaftar. Jika belum terverifikasi, minta kirim ulang OTP.');
            }
            if ($action === 'resend') return redirect('/verifikasi-email')->withErrors(['form' => $payload['message'] ?? 'OTP belum terkirim.']);
            return back()->withErrors(['form' => $payload['message'] ?? 'Permintaan belum dapat diproses.'])->withInput($request->only('name', 'email', 'phone', 'category', 'institution', 'student_number'));
        }
        if (in_array($action, ['login', 'admin', 'supir'], true)) {
            $request->session()->regenerate();
        }
        $email = strtolower(trim((string) $request->input('email')));
        if (in_array($action, ['register', 'forgot', 'resend'], true)) {
            $request->session()->put('auth.pending_email', $email);
        }
        $target = match ($action) {
            'register' => '/verifikasi-email',
            'forgot' => '/reset-sandi',
            'admin' => '/admin', 'supir' => '/supir', 'login' => '/',
            'resend' => '/verifikasi-email', default => '/masuk',
        };
        if ($action === 'logout') {
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }
        $redirect = redirect($target)->with('notice', $payload['message'] ?? 'Berhasil.');
        foreach ($response->headers->getCookies() as $cookie) {
            $redirect->withCookie($cookie);
        }

        return $redirect;
    }
}
