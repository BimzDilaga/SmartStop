<?php

return [
    'data_mode' => env('SMARTSTOP_DATA_MODE', 'demo'),
    'ticket_demo' => (bool) env('SMARTSTOP_TICKET_DEMO', true),
    'demo_admin' => (bool) env('SMARTSTOP_DEMO_ADMIN', false),
    'frontend_origin' => env('FRONTEND_ORIGIN', 'http://127.0.0.1:3000'),
    'otp_secret' => env('OTP_SECRET', ''),
    'otp_mode' => env('OTP_MODE', 'console'),
    'session_cookie_name' => 'smartstop_session',
    'session_ttl_days' => (int) env('SMARTSTOP_SESSION_TTL_DAYS', 7),

    'admin' => [
        'name' => env('ADMIN_NAME', ''),
        'email' => env('ADMIN_EMAIL', ''),
        'password' => env('ADMIN_PASSWORD', ''),
    ],
];
