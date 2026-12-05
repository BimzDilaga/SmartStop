<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Middleware\RequireSessionAuth;
use App\Models\AuthSession;
use App\Models\User;
use App\Services\OtpService;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Symfony\Component\HttpFoundation\Cookie;

class AuthController extends Controller
{
    public function __construct(private readonly OtpService $otpService)
    {
    }

    private function normalizeEmail(mixed $value): string
    {
        return strtolower(trim((string) ($value ?? '')));
    }

    private function validPassword(mixed $password): bool
    {
        return is_string($password)
            && mb_strlen($password) >= 8
            && strlen($password) <= 72;
    }

    private function makeSessionCookie(string $token, int $minutes): Cookie
    {
        return cookie(
            name: (string) config('smartstop.session_cookie_name', 'smartstop_session'),
            value: $token,
            minutes: $minutes,
            path: '/',
            domain: config('session.domain'),
            secure: (bool) config('session.secure', false),
            httpOnly: true,
            raw: false,
            sameSite: 'lax'
        );
    }

    public function register(Request $request): JsonResponse
    {
        $name = $request->input('name');
        $phone = $request->input('phone');
        $password = $request->input('password');
        $category = $request->input('category');
        $email = $this->normalizeEmail($request->input('email'));

        if (
            !is_string($name)
            || trim($name) === ''
            || mb_strlen(trim($name)) > 100
            || strlen($email) > 254
            || !filter_var($email, FILTER_VALIDATE_EMAIL)
            || !$this->validPassword($password)
        ) {
            return response()->json([
                'message' => 'Data tidak valid. Password minimal 8 karakter',
            ], 400);
        }

        if ($phone !== null && $phone !== '' && (!is_string($phone) || !preg_match('/^[+0-9\s-]{8,20}$/', $phone))) {
            return response()->json([
                'message' => 'Nomor telepon tidak valid',
            ], 400);
        }

        $allowedCategories = ['umum', 'pelajar', 'mahasiswa'];
        $normalizedCategory = is_string($category) && $category !== '' ? strtolower(trim($category)) : 'umum';
        if (!in_array($normalizedCategory, $allowedCategories, true)) {
            return response()->json([
                'message' => 'Tipe akun tidak valid. Pilih Umum atau Pelajar',
            ], 400);
        }

        if ($normalizedCategory !== 'umum' && ! $request->hasFile('document')) {
            return response()->json(['message' => 'Kartu pelajar atau mahasiswa wajib diunggah.'], 422);
        }
        if ($normalizedCategory !== 'umum') {
            $request->validate(['institution' => 'required|string|max:150', 'student_number' => 'required|string|max:50']);
        }
        $uploadedDocument = null;
        if ($normalizedCategory !== 'umum' && $request->hasFile('document')) {
            $file = $request->file('document');
            $validated = PassengerVerificationController::validateUploadedDocument($file);
            if ($validated['error'] !== null) {
                return response()->json(['message' => $validated['error']], $validated['status']);
            }
            $uploadedDocument = [
                'name' => mb_substr($file->getClientOriginalName(), 0, 255),
                'mime' => $validated['mime'],
                'size' => (int) $file->getSize(),
                'data' => 'ENC1:'.Crypt::encryptString($validated['contents']),
            ];
        }

        $rounds = (int) config('hashing.bcrypt.rounds', 12);

        try {
            $user = DB::transaction(function () use ($name, $email, $phone, $password, $rounds, $normalizedCategory, $uploadedDocument, $request) {
                $user = User::create([
                    'name' => trim($name),
                    'email' => $email,
                    'phone' => $phone ?: null,
                    'password_hash' => Hash::make($password, ['rounds' => $rounds]),
                    'role' => 'penumpang',
                    'category' => 'umum',
                    'registration_category' => $normalizedCategory,
                    'status' => 'menunggu_verifikasi',
                ]);

                if ($uploadedDocument !== null) {
                    DB::table('verifikasi_pendidikan')->insert([
                        'user_id' => $user->id,
                        'category' => $normalizedCategory,
                        'institution' => trim($request->input('institution')),
                        'student_number' => trim($request->input('student_number')),
                        'document_name' => $uploadedDocument['name'],
                        'document_mime' => $uploadedDocument['mime'],
                        'document_size' => $uploadedDocument['size'],
                        'document_data' => $uploadedDocument['data'],
                        'status' => 'Menunggu',
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]);
                }

                return $user;
            });
        } catch (QueryException $e) {
            if (($e->errorInfo[1] ?? null) === 1062 || str_contains(strtolower($e->getMessage()), 'unique')) {
                return response()->json([
                    'message' => 'Email sudah terdaftar',
                ], 409);
            }

            throw $e;
        }

        // Account creation has committed; delivery failure must still open verification.
        $delivered = false;
        try {
            $delivered = $this->otpService->createOTP($user->id, $email, 'register');
        } catch (\Throwable $error) {
            report($error);
        }

        return response()->json([
            'message' => $delivered ? 'Registrasi berhasil. Silakan cek email untuk kode OTP verifikasi' : 'Akun sudah tersimpan, tetapi OTP belum terkirim. Minta kirim ulang di halaman verifikasi atau hubungi admin.',
            'data' => [
                'id' => $user->id,
                'email' => $email,
                'category' => $user->category,
                'requiresVerification' => true,
                'otp_sent' => $delivered,
            ],
        ], 201);
    }

    public function verifyEmail(Request $request): JsonResponse
    {
        $parts = explode(':', (string) $request->input('token', ''));
        $email = $this->normalizeEmail($request->input('email') ?: ($parts[0] ?? ''));
        $otp = (string) ($request->input('otp') ?: ($parts[1] ?? ''));

        if (!preg_match('/^\d{6}$/', $otp)) {
            return response()->json([
                'message' => 'Kode OTP harus terdiri dari 6 digit',
            ], 400);
        }

        $user = User::where('email', $email)
            ->whereIn('status', ['menunggu_verifikasi', 'aktif'])->whereNull('email_verified_at')
            ->first(['id']);

        if (!$user) {
            return response()->json([
                'message' => 'Pengajuan verifikasi tidak valid',
            ], 400);
        }

        $valid = $this->otpService->verifyOTP($user->id, $otp, 'register', function () use ($user) {
            $affected = DB::table('users')
                ->where('id', $user->id)
                ->whereIn('status', ['menunggu_verifikasi', 'aktif'])->whereNull('email_verified_at')
                ->update([
                    'status' => 'aktif',
                    'email_verified_at' => now(),
                    'updated_at' => now(),
                ]);

            if ($affected === 0) {
                throw new \RuntimeException('Status akun sudah berubah');
            }
        });

        if (!$valid) {
            return response()->json([
                'message' => 'OTP salah, kedaluwarsa, atau sudah digunakan',
            ], 400);
        }

        return response()->json([
            'message' => 'Email berhasil diverifikasi',
            'data' => ['verified' => true],
        ]);
    }

    public function resendVerification(Request $request): JsonResponse
    {
        $email = $this->normalizeEmail($request->input('email'));

        $user = User::where('email', $email)
            ->whereIn('status', ['menunggu_verifikasi', 'aktif'])->whereNull('email_verified_at')
            ->first(['id']);

        if ($user && !$this->otpService->createOTP($user->id, $email, 'register')) {
            return response()->json(['message' => 'Tunggu 60 detik sejak permintaan OTP terakhir sebelum meminta lagi.'], 429)->header('Retry-After', '60');
        }

        return response()->json([
            'message' => 'Jika memenuhi syarat, OTP baru akan dikirim',
        ]);
    }

    private function performRoleLogin(Request $request, string $expectedRole): JsonResponse
    {
        $email = $this->normalizeEmail($request->input('email'));
        $password = $request->input('password');
        $requestedCategory = $expectedRole === 'penumpang' ? $request->input('category') : null;

        if (is_string($requestedCategory) && $requestedCategory !== '') {
            $requestedCategory = strtolower(trim($requestedCategory));
            if (!in_array($requestedCategory, ['umum', 'pelajar', 'mahasiswa'], true)) {
                return response()->json([
                    'message' => 'Tipe akun tidak valid. Pilih Umum atau Pelajar',
                ], 400);
            }
        } else {
            $requestedCategory = null;
        }

        if ($email === '' || !$this->validPassword($password)) {
            return response()->json([
                'message' => 'Email atau password tidak valid',
            ], 400);
        }

        $user = User::where('email', $email)
            ->where('role', $expectedRole)
            ->first();

        if (!$user || !$user->verifyPassword($password)) {
            return response()->json([
                'message' => 'Email atau password salah',
            ], 401);
        }

        if ($requestedCategory !== null) {
            $isStudentAccount = in_array($user->registration_category, ['pelajar', 'mahasiswa'], true)
                || in_array($user->category, ['pelajar', 'mahasiswa'], true);
            if ($requestedCategory === 'umum' && $isStudentAccount) {
                return response()->json([
                    'message' => 'Akun ini terdaftar sebagai Pelajar. Silakan pilih tipe login Pelajar.',
                ], 403);
            }
            if (in_array($requestedCategory, ['pelajar', 'mahasiswa'], true) && !$isStudentAccount) {
                return response()->json([
                    'message' => 'Akun ini terdaftar sebagai Umum. Silakan pilih tipe login Umum.',
                ], 403);
            }
        }

        $rounds = (int) config('hashing.bcrypt.rounds', 12);
        if (Hash::needsRehash($user->password_hash, ['rounds' => $rounds])) {
            $user->password_hash = Hash::make($password, ['rounds' => $rounds]);
            $user->save();
        }

        if ($expectedRole === 'penumpang' && !$user->email_verified_at && in_array($user->status, ['aktif','menunggu_verifikasi'], true)) {
            return response()->json(['message' => 'Email belum terverifikasi. Minta kirim ulang OTP atau hubungi admin.', 'data' => ['requiresVerification' => true]], 403);
        }

        if ($user->status !== 'aktif') {
            return response()->json([
                'message' => 'Akun belum aktif atau dinonaktifkan',
            ], 403);
        }

        if ($expectedRole === 'penumpang' && User::needsEducationApproval($user)) {
            return response()->json(['message' => 'Email sudah diverifikasi. Akun Pelajar / Mahasiswa masih menunggu persetujuan kartu oleh admin.'], 403);
        }

        $token = bin2hex(random_bytes(32));
        $ttlDays = (int) config('smartstop.session_ttl_days', 7);

        AuthSession::create([
            'user_id' => $user->id,
            'token_hash' => RequireSessionAuth::hashToken($token),
            'expires_at' => now()->addDays($ttlDays),
            'created_at' => now(),
        ]);

        return response()->json([
            'message' => 'Login berhasil',
            'data' => $user->toPublicArray(),
        ])->withCookie($this->makeSessionCookie($token, $ttlDays * 24 * 60));
    }

    public function passengerLogin(Request $request): JsonResponse
    {
        return $this->performRoleLogin($request, 'penumpang');
    }

    public function adminLogin(Request $request): JsonResponse
    {
        return $this->performRoleLogin($request, 'admin');
    }

    public function driverLogin(Request $request): JsonResponse
    {
        return $this->performRoleLogin($request, 'sopir');
    }

    public function me(Request $request): JsonResponse
    {
        return response()->json([
            'data' => $request->attributes->get('smartstop_user'),
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $cookieName = (string) config('smartstop.session_cookie_name', 'smartstop_session');
        $token = $request->cookie($cookieName);

        if (is_string($token) && $token !== '') {
            AuthSession::where('token_hash', RequireSessionAuth::hashToken($token))->delete();
        }

        return response()->json([
            'message' => 'Logout berhasil',
        ])->withoutCookie($cookieName, '/', config('session.domain'));
    }

    public function forgotPassword(Request $request): JsonResponse
    {
        $email = $this->normalizeEmail($request->input('email'));

        $user = User::where('email', $email)
            ->where('status', 'aktif')
            ->whereNotNull('email_verified_at')
            ->first(['id']);

        if ($user) {
            $this->otpService->createOTP($user->id, $email, 'reset_password');
        }

        return response()->json([
            'message' => 'Jika akun memenuhi syarat, OTP akan dikirim',
        ]);
    }

    public function resetPassword(Request $request): JsonResponse
    {
        $email = $this->normalizeEmail($request->input('email'));
        $otp = (string) $request->input('otp', '');
        $password = $request->input('password');

        if (!preg_match('/^\d{6}$/', $otp) || !$this->validPassword($password)) {
            return response()->json([
                'message' => 'OTP atau password baru tidak valid',
            ], 400);
        }

        $user = User::where('email', $email)
            ->where('status', 'aktif')
            ->whereNotNull('email_verified_at')
            ->first(['id']);

        if (!$user) {
            return response()->json([
                'message' => 'Permintaan reset tidak valid',
            ], 400);
        }

        $rounds = (int) config('hashing.bcrypt.rounds', 12);
        $passwordHash = Hash::make($password, ['rounds' => $rounds]);

        $valid = $this->otpService->verifyOTP($user->id, $otp, 'reset_password', function () use ($user, $passwordHash) {
            $affected = DB::table('users')
                ->where('id', $user->id)
                ->where('status', 'aktif')
                ->update([
                    'password_hash' => $passwordHash,
                    'updated_at' => now(),
                ]);

            if ($affected === 0) {
                throw new \RuntimeException('Status akun sudah berubah');
            }

            DB::table('auth_sessions')->where('user_id', $user->id)->delete();
        });

        if (!$valid) {
            return response()->json([
                'message' => 'OTP tidak valid atau kedaluwarsa',
            ], 400);
        }

        $cookieName = (string) config('smartstop.session_cookie_name', 'smartstop_session');

        return response()->json([
            'message' => 'Password berhasil diperbarui',
        ])->withoutCookie($cookieName, '/', config('session.domain'));
    }
}
