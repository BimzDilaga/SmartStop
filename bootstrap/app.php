<?php

use App\Http\Middleware\RequireOrigin;
use App\Http\Middleware\RequireRole;
use App\Http\Middleware\RequireSessionAuth;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
        apiPrefix: 'api',
    )
    ->withMiddleware(function (Middleware $middleware) {
        $middleware->encryptCookies(except: [
            'smartstop_session',
        ]);

        $middleware->alias([
            'smartstop.auth' => RequireSessionAuth::class,
            'smartstop.role' => RequireRole::class,
            'smartstop.origin' => RequireOrigin::class,
            'web.role' => \App\Http\Middleware\RequireWebRole::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions) {
        $exceptions->shouldRenderJsonWhen(function (Request $request, Throwable $e) {
            if ($request->is('api/*')) {
                return true;
            }

            return $request->expectsJson();
        });
    })->create();
