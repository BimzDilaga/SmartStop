<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

class RequireSessionAuth
{
    public static function hashToken(string $token): string
    {
        return hash('sha256', $token);
    }

    public function handle(Request $request, Closure $next): Response
    {
        try {
            $token = $request->cookie((string) config('smartstop.session_cookie_name', 'smartstop_session'));

            if (!is_string($token) || $token === '') {
                return response()->json([
                    'message' => 'Silakan login terlebih dahulu',
                ], 401);
            }

            $user = DB::table('auth_sessions as s')
                ->join('users as u', 's.user_id', '=', 'u.id')
                ->where('s.token_hash', self::hashToken($token))
                ->where('s.expires_at', '>', now())
                ->where('u.status', 'aktif')
                ->select('u.id', 'u.name', 'u.email', 'u.phone', 'u.role', 'u.category', 'u.registration_category', 'u.email_verified_at', 'u.status')
                ->first();

            if (!$user) {
                return response()->json([
                    'message' => 'Sesi login tidak valid atau berakhir',
                ], 401);
            }

            if ($user->role === 'penumpang' && !$user->email_verified_at) {
                return response()->json(['message' => 'Verifikasi email terlebih dahulu.'], 403);
            }
            if (\App\Models\User::needsEducationApproval($user)) {
                return response()->json(['message' => 'Akun pendidikan menunggu persetujuan admin.'], 403);
            }
            $request->attributes->set('smartstop_user', $user);

        } catch (\Throwable $e) {
            return response()->json([
                'message' => 'Terjadi kesalahan autentikasi',
            ], 500);
        }

        return $next($request);
    }
}
