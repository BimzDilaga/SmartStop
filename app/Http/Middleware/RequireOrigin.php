<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class RequireOrigin
{
    public function handle(Request $request, Closure $next): Response
    {
        $origin = $request->header('Origin');
        $allowed = (string) config('smartstop.frontend_origin', '');

        if ($request->method() !== 'GET' && $origin !== null && $origin !== '' && !in_array($origin, array_filter([$allowed, $request->getSchemeAndHttpHost()]), true)) {
            return response()->json([
                'message' => 'Origin tidak diizinkan',
            ], 403);
        }

        return $next($request);
    }
}
