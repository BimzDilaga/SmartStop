<?php

namespace App\Http\Middleware;

use App\Services\WebIdentity;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class RequireWebRole
{
    public function __construct(private readonly WebIdentity $identity) {}

    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $this->identity->user($request);
        if (! $user) {
            $target = $roles === ['admin'] ? '/admin/masuk' : ($roles === ['sopir'] ? '/supir/masuk' : '/masuk');

            return redirect($target)->with('notice', 'Silakan masuk untuk melanjutkan.');
        }
        abort_unless(in_array($user->role, $roles, true), 403, 'Halaman ini tidak tersedia untuk akun Anda.');

        return $next($request);
    }
}
