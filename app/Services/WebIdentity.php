<?php

namespace App\Services;

use App\Http\Middleware\RequireSessionAuth;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class WebIdentity
{
    public function user(Request $request): ?object
    {
        if ($request->attributes->has('web_identity')) {
            return $request->attributes->get('web_identity');
        }
        $user = null;
        $token = $request->cookie(config('smartstop.session_cookie_name', 'smartstop_session'));
        if (is_string($token) && $token !== '') {
            try {
                $user = DB::table('auth_sessions as s')->join('users as u', 'u.id', '=', 's.user_id')
                    ->where('s.token_hash', RequireSessionAuth::hashToken($token))->where('s.expires_at', '>', now())
                    ->where('u.status', 'aktif')->first(['u.id', 'u.name', 'u.email', 'u.phone', 'u.role', 'u.category', 'u.registration_category', 'u.email_verified_at']);
                if ($user && (($user->role === 'penumpang' && !$user->email_verified_at) || \App\Models\User::needsEducationApproval($user))) $user = null;
            } catch (\Throwable $error) {
                report($error);
            }
        }
        $request->attributes->set('web_identity', $user);
        if ($user) {
            $request->attributes->set('smartstop_user', $user);
        }

        return $user;
    }
}
